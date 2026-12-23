import fs from 'node:fs';
import path from 'node:path';

export const catalog = {
    club: {title:'Клуб • 1 місяць', price:99},
    halo: {title:'Рамка «Полярне сяйво»', price:39},
    card: {title:'Картка «Чорне золото»', price:49},
    neon: {title:'Камера «Неон»', price:39}
};
type Item = keyof typeof catalog;
type Profile = {photo?:string; equipped?:Item[]; purchases?:{item:Item;at:number}[]};
const dir = () => process.env.MAFIA_DATA_DIR;
function read<T>(name:string, fallback:T):T {
    if (!dir()) return fallback;
    const file = path.join(dir()!,name+'.json');
    return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')) : fallback;
}
function write(name:string, data:unknown) {
    if (!dir()) throw new Error('Storage not configured');
    fs.mkdirSync(dir()!,{recursive:true});
    const file = path.join(dir()!,name+'.json');
    fs.writeFileSync(file+'.tmp', JSON.stringify(data),{mode:0o600});
    fs.renameSync(file+'.tmp',file);
}
const key = (id:string) => 'profile-'+Buffer.from(id).toString('base64url');
const subscriptions = () => read<Record<string,number>>('subscriptions',{});
export const isSubscriber = (id:string) => subscriptions()[id] > Date.now();
export const demo = () => process.env.MAFIA_DEMO === '1' &&
    process.env.SUPABASE_URL === 'http://127.0.0.1:3302';
export function account(id:string) {
    const p = read<Profile>(key(id),{});
    const expires = subscriptions()[id] || 0;
    const purchases = p.purchases || [];
    const owned = (Object.keys(catalog) as Item[]).filter(item =>
        expires > Date.now() || (item !== 'club' && purchases.some(x=>x.item===item)));
    return {photo:p.photo, equipped:(p.equipped||[]).filter(x=>owned.includes(x)), purchases, owned, expires};
}
// Only the loopback fixture can simulate settlement. No client-supplied amount or expiry.
export function simulate(id:string, item:Item) {
    if (!demo() || !Object.hasOwnProperty.call(catalog,item)) return false;
    const p = account(id);
    if (p.owned.includes(item)) return false;
    const at = Date.now();
    if (item==='club') {
        const date = new Date(at);
        const day = date.getUTCDate();
        date.setUTCMonth(date.getUTCMonth()+1,1);
        const last = new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0));
        date.setUTCDate(Math.min(day,last.getUTCDate()));
        write('subscriptions',{...subscriptions(),[id]:date.getTime()});
    }
    write(key(id),{photo:p.photo,equipped:p.equipped,purchases:[{item,at},...p.purchases]});
    return true;
}
function validPhoto(value:unknown): value is string {
    if (typeof value!=='string'||value.length>95000||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(value)) return false;
    const b = Buffer.from(value.slice(23),'base64');
    if (b[b.length-2]!==255 || b[b.length-1]!==217) return false;
    for(let i=2;i+9<b.length && b[i]===255;) {
        const marker=b[i+1], len=b.readUInt16BE(i+2);
        if (marker===192 || marker===194) return b.readUInt16BE(i+5)===256 && b.readUInt16BE(i+7)===256;
        if (marker===218 || len<2) break;
        i+=2+len;
    }
    return false;
}
export function customize(id:string, body:{photo?:unknown;toggle?:Item}) {
    const p=account(id);
    if (body.toggle && body.toggle!=='club' && p.owned.includes(body.toggle)) {
        p.equipped=p.equipped.includes(body.toggle)?p.equipped.filter(x=>x!==body.toggle):[...p.equipped,body.toggle];
    } else if (body.photo===null || validPhoto(body.photo)) p.photo=body.photo || undefined;
    else return false;
    write(key(id),{photo:p.photo,equipped:p.equipped,purchases:p.purchases});
    return true;
}