import { supabase } from '../supabase';
type Item = 'club'|'halo'|'card'|'neon';
type Game = {id:string;endedAt:string;role:string;won:boolean;delta:number;peers:{id:string;name:string;vote:number}[]};
export type Account = {
    history:{mmr:number;trust:number;likes:number;dislikes:number;games:Game[]};
    photo?:string;equipped:Item[];owned:Item[];expires:number;demo:boolean;
    purchases:{item:Item;at:number}[];catalog:Record<Item,{title:string;price:number}>;
};
export async function clubRequest(body?:object):Promise<Account> {
    const {data:{session}}=await supabase.auth.getSession();
    if (!session) throw new Error();
    const response=await fetch((process.env.REACT_APP_API_URL || 'http://localhost:3001')+'/me/club',{
        method:body?'POST':'GET',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
        body:body?JSON.stringify(body):undefined
    });
    if(!response.ok) throw new Error();
    return response.json();
}
type Props={account:Account; act:(body:object)=>void;busy:boolean};
const date=(d:string|number)=>new Date(d).toLocaleDateString('uk-UA');
const roles:Record<string,string>={mafia:'Мафія',boss:'Дон',detective:'Детектив',doctor:'Лікар',lover:'Коханка',civilian:'Мирний житель'};
export function History({account:{history:h},act,busy}:Props){
    return <>
        <div className="clubStats">
            <div>MMR<b>{h.mmr}</b></div><div>Довіра<b>{h.trust}/100</b></div>
            <div>Партій<b>{h.games.length}</b></div>
        </div>
        <p>Отримані оцінки • {h.likes} за, {h.dislikes} проти. Довіра стартує з 50. MMR змінюється лише за столами на 8 або 11 гравців.</p>
        {!h.games.length && <h3>Тут з’явиться ваша перша завершена партія.</h3>}
        {h.games.map(g=><details key={g.id} data-match={g.id}>
            <summary><b>{g.won?'Перемога':'Поразка'}</b> · {roles[g.role] || g.role} · {date(g.endedAt)} · {g.delta>0?'+':''}{g.delta} MMR</summary>
            <p>Оцініть гру учасників. Повторний клік скасує оцінку.</p>
            {g.peers.map(peer=><div className="clubPeer" key={peer.id}><span>{peer.name}</span>
                {[1,-1].map(v=><button key={v} type="button" data-vote={v} disabled={busy} aria-pressed={peer.vote===v}
                    onClick={()=>act({action:'rate',game:g.id,target:peer.id,vote:peer.vote===v?0:v})}>
                    {v===1?'Лайк':'Дизлайк'}</button>)}</div>)}
        </details>)}
    </>;
}
const info={club:'Усі три стилі на місяць і +60 с на обговорення. Одна активація на весь стіл за партію, лише для живого гравця.',
    halo:'Градієнтне кільце навколо аватара.',card:'Золоте оформлення картки за столом.',neon:'Світловий контур відео.'};
export function Store({account:a,act,busy}:Props){
    return <>
        <p>{a.demo?'Тестовий магазин. Активації без списань.':'Попередні ціни. Приймання платежів ще не підключено.'}</p>
        {(Object.keys(a.catalog) as Item[]).map(item=>{
            const product=a.catalog[item], active=a.equipped.includes(item);
            return <article className={'clubProduct '+item} key={item}>
                <small>{item==='club'?'Підписка':'Разова покупка'} · {product.price} ₴</small>
                <h3>{product.title}</h3><p>{info[item]}</p>
                {a.owned.includes(item)?item==='club'?<b>Активна до {date(a.expires)}</b>:
                    <button type="button" disabled={busy} data-equip={item} aria-pressed={active}
                        onClick={()=>act({action:'customize',toggle:item})}>{active?'Зняти':'Застосувати'}</button>:
                    <button type="button" disabled={busy||!a.demo} data-buy={item}
                        onClick={()=>act({action:'simulate',item})}>{a.demo?'Активувати в тесті':'Незабаром'}</button>}
            </article>;
        })}
        <h3>Історія {a.demo?'тестових активацій':'платежів'}</h3>
        {!a.purchases.length && <p>Записів ще немає.</p>}
        {a.purchases.map(p=><p key={p.at}>{date(p.at)} · {a.catalog[p.item].title}</p>)}
    </>;
}