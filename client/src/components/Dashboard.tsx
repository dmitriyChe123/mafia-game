import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../supabase';
import { Portrait, aliases, cameraStyle, finishes, readStyle } from './PlayerStyle';
import AvatarCrop from './AvatarCrop';
import { Account, clubRequest, History, Store } from './Club';
import './Dashboard.css';

const pages = {
    profile: ['Мій профіль','Ім’я, яке бачать інші гравці за столом.','M4 21v-2a8 6 0 0 1 16 0v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0'],
    avatar: ['Аватар','Виберіть свій образ для гри без камери.','M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0 M8 10h1m6 0h1M8 15q4 4 8 0'],
    camera: ['Рамка камери','Оберіть колір контуру для свого відео.','M3 6h12v12H3z M15 10l6-4v12l-6-4'],
    frame: ['Рамка аватара','Підкресліть портрет кольоровою рамкою.','M12 2l10 10-10 10L2 12z M12 7l5 5-5 5-5-5z'],
    history: ['Історія і рейтинги','Ваші результати, MMR та довіра від гравців.','M3 3v18h18 M7 16v3 M12 11v8 M17 6v13'],
    store: ['Магазин','Підписка, косметика та додатковий час на обговорення.','M3 6h18l-2 13H5L3 6z M8 6a4 4 0 0 1 8 0'],
    security: ['Безпека','Установіть новий пароль для входу за поштою.','M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3'],
    billing: ['Оплата','Доступ до гри та історія платежів.','M2 5h20v14H2z M2 10h20 M6 15h4']
};
type Page = keyof typeof pages;
function Icon({page}:{page:Page}) {
    return <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden><path d={pages[page][2]}/></svg>;
}
export default function Dashboard() {
    const [page, go] = useState<Page>('profile');
    const [menu, open] = useState(false);
    const [user, setUser] = useState<{name:string,email:string,style:ReturnType<typeof readStyle>,photo?:string}>();
    const [nick, rename] = useState('');
    const [choice, select] = useState(0);
    const [busy, wait] = useState(false);
    const [message, report] = useState('');
    const [account, setAccount] = useState<Account>();
    const [crop, setCrop] = useState(false);
    useEffect(() => {
        let active = true;
        supabase.auth.getUser().then(({data:{user:u}}) => {
            if (!active) return;
            if (!u) return report('Не вдалося завантажити профіль. Оновіть сторінку.');
            const name = [u.user_metadata?.name,u.user_metadata?.full_name,u.email?.split('@')[0]].find(v => typeof v === 'string' && v.trim()) || 'Гравець';
            setUser({name,email:u.email || '',style:readStyle(u.user_metadata?.mafiaStyle)});
            rename(name);
            clubRequest().then(a => { setAccount(a); if (a.photo) setUser(current => current ? {...current,photo:a.photo} : current); }).catch(() => undefined);
        });
        return () => {active=false};
    }, []);
    if (!user) return <main className="club">{message || 'Завантаження…'} <Link to="/">До лобі</Link></main>;
    const {style,name,email} = user;
    const slot = page === 'avatar' || page === 'frame' || page === 'camera' ? page : null;
    const preview = slot ? {...style,[slot]:choice} : style;
    const changePage = (p:Page) => {
        go(p); open(false); report(''); rename(name);
        if (p === 'avatar') setCrop(true);
        if (p==='avatar' || p==='camera' || p==='frame') select(style[p]);
        window.scrollTo(0,0);
    };
    const save = async (e:FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (busy) return;
        const form = e.currentTarget;
        const fields = new FormData(form);
        const password = String(fields.get('password') || '');
        if (page==='security' && password !== fields.get('confirm')) return report('Паролі не збігаються');
        if (page==='profile' && !nick.trim()) return report('Введіть нікнейм');
        wait(true); report('');
        try {
            const {error} = await supabase.auth.updateUser(page==='security' ? {password} :
                {data:slot ? {mafiaStyle:preview} : {name:nick.trim()}});
            if (error) {
                report(error.code==='same_password' ? 'Виберіть інший пароль' : 'Не вдалося зберегти. Перевірте дані або увійдіть повторно.');
                return;
            }
            if (page==='security') form.reset();
            setUser({name:nick.trim(),email,style:preview});
            rename(nick.trim()); report('Збережено');
        } finally { wait(false); }
    };
    const act = async (body:object) => {
        wait(true); report('');
        try { setAccount(await clubRequest(body)); report('Збережено'); }
        catch { report('Не вдалося зберегти зміни'); }
        finally { wait(false); }
    };
    const savePhoto = async (photo:string) => { setCrop(false); await act({action:'customize',photo}); };
    const nav = (Object.keys(pages) as Page[]).map(p =>
        <button key={p} data-page={p} aria-current={page===p?'page':undefined} disabled={busy} onClick={()=>changePage(p)}><Icon page={p}/>{pages[p][0]}</button>);
    return <main className="club" onKeyDown={e=>{if(e.key==='Escape') open(false)}}>
        <header><Link to="/" className="clubLogo">♠ Мафія</Link>
            <Link to="/">← До лобі</Link>
            <button aria-label="Меню" aria-expanded={menu} onClick={()=>open(!menu)}>{menu?'×':'☰'}</button>
        </header>
        <div className="clubShell">
            <aside className={menu?'expanded':''}>
                <div className="clubId"><div><Portrait {...style}/></div><b>{name}</b></div>
                <small>Кабінет гравця</small><nav>{nav}</nav>
            </aside>
            <section hidden={menu} className="clubBody">
                <small>Особистий кабінет</small>
                <h1>{pages[page][0]}</h1><p>{pages[page][1]}</p>
                <form key={page} onSubmit={save} onChange={()=>report('')}>
                    {page==='profile' && <>
                        <div className="clubCover"><div><Portrait {...style}/></div><button type="button" disabled={busy} onClick={()=>changePage('avatar')}>Змінити аватар ↗</button></div>
                        <button type="button" className="club-photo-button" onClick={()=>setCrop(true)}>Завантажити власне фото</button>
                        {user.photo && <img data-avatar="custom" className="clubCustomAvatar" src={user.photo} alt="Ваш аватар" />}
                        <label>Нікнейм<input name="nickname" value={nick} disabled={busy} onChange={e=>rename(e.target.value)} required maxLength={24}/></label>
                        <label>Електронна пошта<input readOnly value={email}/></label>
                    </>}
                    {page==='history' && account && <History account={account} act={act} busy={busy}/>}
                    {page==='store' && account && <Store account={account} act={act} busy={busy}/>}
                    {slot==='avatar' && <>
                        {user.photo && <img data-avatar="custom" className="clubCustomAvatar" src={user.photo} alt="Ваш аватар" />}
                        <button type="button" className="club-photo-button" onClick={()=>setCrop(true)}>Завантажити власне фото</button>
                    </>}
                    {slot && <div className="clubGrid">{(slot==='avatar'?aliases:finishes).map((title,i)=>
                        <button type="button" key={i} data-choice={i} aria-pressed={choice===i} disabled={busy}
                            onClick={()=>{select(i);report('')}}>
                            {slot==='camera'?<div className="clubVideo" style={cameraStyle(i)}><Portrait avatar={style.avatar} frame={0}/></div>:
                            <div className="clubFace"><Portrait avatar={slot==='avatar'?i:style.avatar} frame={slot==='frame'?i:style.frame}/></div>}
                            {title}
                        </button>)}</div>}
                    {page==='security' && <>
                        <label>Новий пароль<input type="password" name="password" required minLength={8} disabled={busy} placeholder="Щонайменше 8 символів" autoComplete="new-password"/></label>
                        <label>Повторіть пароль<input type="password" name="confirm" required minLength={8} disabled={busy} autoComplete="new-password"/></label>
                        <p>Пароль облікового запису Google залишиться без змін.</p>
                    </>}
                    {page==='billing'? account ? <Store account={account} act={act} busy={busy}/> : <>
                        <div className="clubPlan"><small>Доступ до гри</small><h2>Безкоштовно</h2><p>Платежі поки що не підключені.</p></div>
                        <h3>Історія платежів</h3><p>Тут з’являться квитанції після підключення оплати.</p>
                    </>:<footer><button type="submit" disabled={busy}>{busy?'Збереження…':'Зберегти зміни'}</button><span role="status">{message}</span></footer>}
                </form>
            </section>
        </div>
        {crop && <AvatarCrop onCrop={savePhoto}/>}
    </main>;
}
