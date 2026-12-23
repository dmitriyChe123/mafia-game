import { FormEvent, memo, useState } from 'react';
import './noir.css';
import { supabase } from '../supabase';

export default function Auth() {
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isRegister, setIsRegister] = useState(false);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();

        setLoading(true);
        setMessage('');

        if (isRegister) {
            if (!name.trim()) {
                setMessage('Введіть ім’я');
                setLoading(false);
                return;
            }

            const { error } = await supabase.auth.signUp({
                email,
                password,
                options: {
                    data: {
                        name: name.trim(),
                    },
                },
            });

            if (error) {
                setMessage(error.message);
            } else {
                setMessage(
                    'Обліковий запис створено. Підтвердьте адресу в листі на вашій пошті.'
                );
            }
        } else {
            const { error } =
                await supabase.auth.signInWithPassword({
                    email,
                    password,
                });

            if (error) {
                setMessage(error.message);
            }
        }

        setLoading(false);
    };

    const handleGoogleLogin = async () => {
        setMessage('');
        setLoading(true);
        try {
            const settings = await fetch(process.env.REACT_APP_SUPABASE_URL + '/auth/v1/settings', {
                headers: { apikey: process.env.REACT_APP_SUPABASE_ANON_KEY! },
                signal: AbortSignal.timeout(8000),
            });
            if (!settings.ok) throw new Error();
            if (!(await settings.json()).external?.google) {
                setMessage('Вхід через Google поки недоступний. Скористайтеся електронною поштою.');
                return;
            }
            const { error } = await supabase.auth.signInWithOAuth({
                provider: 'google',
                options: { redirectTo: window.location.origin },
            });
            if (error) throw error;
        } catch {
            setMessage('Не вдалося розпочати вхід через Google. Спробуйте ще раз.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="noir noir-auth">
            <NightCity />
            <header className="noir-poster">
                <p className="noir-caption">Гра на довіру</p>
                <h1>Мафія</h1>
                <div className="noir-rule" aria-hidden="true">◆</div>
            </header>
            <section className="noir-panel" aria-labelledby="sign-title">
                <div className="noir-suits" aria-hidden="true">♠ <span>♦</span> ♣ <span>♥</span></div>
                <h2 id="sign-title">{isRegister ? 'Реєстрація' : 'Вхід до клубу'}</h2>
                <form onSubmit={handleSubmit}>
                    {isRegister && (
                        <label>Ім’я
                            <input type="text" placeholder="Ваше ім’я" autoComplete="nickname"
                                value={name} onChange={e => setName(e.target.value)} required />
                        </label>
                    )}
                    <label>Електронна пошта
                        <input type="email" placeholder="name@example.com" autoComplete="email"
                            value={email} onChange={e => setEmail(e.target.value)} required />
                    </label>
                    <label>Пароль
                        <input type="password" placeholder="Щонайменше 6 символів"
                            autoComplete={isRegister ? 'new-password' : 'current-password'}
                            value={password} onChange={e => setPassword(e.target.value)} minLength={6} required />
                    </label>
                    <button type="submit" disabled={loading} className="noir-primary">
                        {loading ? 'Зачекайте…' : isRegister ? 'Зареєструватися' : 'Увійти'}
                    </button>
                </form>
                {message && <p className="noir-message" role="status">{message}</p>}
                <div className="noir-rule">або</div>
                <button onClick={handleGoogleLogin} className="noir-google" disabled={loading}>
                    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                        <path fill="#4285f4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.71v2.26h2.91c1.7-1.57 2.69-3.88 2.69-6.61"/>
                        <path fill="#34a853" d="M9 18c2.43 0 4.47-.81 5.95-2.19l-2.91-2.26c-.81.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.71H.95v2.33A9 9 0 0 0 9 18"/>
                        <path fill="#fbbc05" d="M3.96 10.7a5.4 5.4 0 0 1 0-3.4V4.97H.95a9 9 0 0 0 0 8.06z"/>
                        <path fill="#ea4335" d="M9 3.59c1.32 0 2.5.46 3.44 1.35l2.58-2.58A8.65 8.65 0 0 0 9 0 9 9 0 0 0 .95 4.97L3.96 7.3A5.31 5.31 0 0 1 9 3.59"/>
                    </svg>
                    Увійти через Google
                </button>
                <button className="noir-link" disabled={loading}
                    onClick={() => { setIsRegister(!isRegister); setMessage(''); }}>
                    {isRegister ? 'Вже є обліковий запис? Увійти' : 'Створити обліковий запис'}
                </button>
            </section>
        </main>
    );
}

// Bake the lit windows into a handful of paths, avoiding thousands of DOM nodes.
function skyline(seed: number, distance: number) {
    let state = seed;
    const rand = () => (state = state * 16807 % 2147483647) / 2147483647;
    let blocks = '', warm = '', bright = '';
    for (let x = -25; x < 1620;) {
        const width = 26 + Math.floor(rand() * 52);
        const y = Math.floor(817 - (100 + rand() * 275) * distance);
        const spire = rand() > 0.75;
        blocks += 'M' + x + ' 829V' + y + 'h' + width + 'V829Z';
        if (spire) {
            const center = x + Math.floor(width / 2);
            blocks += 'M' + (center - 11) + ' ' + y + 'v-21h5v-15h5l1-59 1 59h5v15h5v21Z';
            bright += 'M' + (center - 1) + ' ' + (y - 97) + 'h2v3h-2Z';
        }
        for (let i = 6; i < width - 6; i += 8) {
            for (let j = y + 9; j < 805; j += 13) {
                if (rand() > 0.45) continue;
                const pane = 'M' + (x + i) + ' ' + j + 'h3v6h-3Z';
                if (rand() > 0.8) bright += pane;
                else warm += pane;
            }
        }
        x += width + Math.floor(rand() * 7);
    }
    return {blocks, warm, bright};
}

const layers = [skyline(393, 1.1), skyline(101, 0.89), skyline(567, 0.54)];
export const NightCity = memo(function NightCity() {
    return (
        <svg className="noir-city" viewBox="0 0 1600 1000" preserveAspectRatio="none" aria-hidden="true">
            <defs>
                <linearGradient id="sky" x2="0" y2="1">
                    <stop stopColor="#070f19"/><stop offset=".36" stopColor="#253443"/>
                    <stop offset=".65" stopColor="#996151"/><stop offset=".81" stopColor="#fab870"/>
                    <stop offset=".82" stopColor="#203243"/><stop offset="1" stopColor="#040911"/>
                </linearGradient>
                <radialGradient id="haze">
                    <stop stopColor="#ffdb94"/><stop offset=".37" stopColor="#e29956" stopOpacity=".55"/>
                    <stop offset="1" stopColor="#fa8552" stopOpacity="0"/>
                </radialGradient>
                <linearGradient id="moon" x2="0" y2="1">
                    <stop stopColor="#fff6ce"/><stop offset="1" stopColor="#f5a459"/>
                </linearGradient>
                <linearGradient id="coat">
                    <stop stopColor="#10151b"/><stop offset=".47" stopColor="#070d16"/><stop offset="1" stopColor="#272127"/>
                </linearGradient>
                <pattern id="ripples" width="157" height="36" patternUnits="userSpaceOnUse">
                    <path stroke="#f3ad65" strokeWidth="2" d="M0 6h33m34 3h26m-69 9h23m47 7h46m-92 8h29"/>
                </pattern>
                <g id="towers">
                    {layers.map(({blocks, warm, bright}, i) => (
                        <g key={i}>
                            <path fill={['#544046', '#222735', '#101621'][i]} d={blocks}/>
                            <path fill="#f2a362" opacity=".34" d={warm}/>
                            <path fill="#ffdc98" d={bright}/>
                        </g>
                    ))}
                </g>
                <filter id="paper">
                    <feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="3" stitchTiles="stitch"/>
                </filter>
            </defs>
            <path fill="url(#sky)" d="M0 0H1600V1000H0Z"/>
            <circle fill="url(#haze)" cx="490" cy="550" r="440"/>
            <circle fill="url(#moon)" cx="490" cy="550" r="161"/>
            <path fill="#ffc07e" opacity=".27" d="M0 465l290-49 129 25 186 11-219 8-86 21zM591 499l207-43 319 40-394-8z"/>
            <path fill="#ffeac0" opacity=".09" d="M76 750L742 105 142 750M861 756L315 37 825 768"/>
            <use href="#towers"/>
            <use href="#towers" transform="translate(0 1197) scale(1 -.45)" opacity=".26"/>
            <path fill="url(#ripples)" opacity=".23" d="M0 830H1600V1000H0Z"/>
            <g fill="#090e16">
                <path d="M0 773H1600V792H0ZM82 824V542H98V824ZM133 824V542H149V824ZM98 551H133V568H98ZM98 620H133V635H98ZM774 833V620H790V833ZM813 833V620H829V833ZM790 630H813V642H790ZM790 680H813V689H790Z"/>
                <path stroke="#0a101a" strokeWidth="4" fill="none" d="M-30 675Q38 638 90 545M141 545Q460 875 783 625M820 625Q1030 837 1190 647"/>
                {Array.from({length: 31}, (_, i) => {
                    const t = i / 31;
                    return <path key={i} stroke="#0a101a" strokeWidth="2"
                        d={'M' + (141 + t * 642) + ' ' + (545 + 660*t - 580*t*t) + 'V778'}/>;
                })}
                <path stroke="#ffc279" strokeDasharray="3 14" strokeWidth="4" d="M0 773H1600"/>
            </g>
            <g className="noir-figure" transform="translate(40 12)">
                <path fill="#070d14" d="M357 553Q380 527 459 526L519 542 533 573 528 589 546 612 531 619 532 633 526 637 530 644 524 649Q530 677 510 680L477 679 461 742 355 665 378 616Z"/>
                <path fill="#b77b4e" d="M528 589L546 612 532 618 536 611ZM524 649L519 669 505 679 520 678Z"/>
                <path fill="#070e16" stroke="#aa7853" strokeWidth="2" d="M287 535Q301 524 359 521L383 428Q389 418 409 422L465 439 508 436Q523 439 526 458L536 535Q624 557 605 566 566 583 430 562T287 535Z"/>
                <path fill="#20212a" d="M360 518L369 491 531 508 536 535Z"/>
                <path fill="#653336" d="M369 489L503 505 530 501 530 507Z"/>
                <path fill="url(#coat)" stroke="#0a0e16" strokeWidth="4" d="M145 1000L183 849Q198 786 250 755L348 698 313 620 464 667 526 718 664 803Q692 824 724 1000Z"/>
                <path fill="#0b1018" d="M313 620L464 667 562 814 410 690 356 706ZM264 776L401 713 337 768 419 777 524 987 342 832 371 800Z"/>
                <path fill="none" stroke="#bb8056" strokeWidth="3" d="M313 620L464 667 526 718 666 803Q690 827 706 898"/>
                <path fill="#48242e" d="M522 742L634 829 561 816Z"/>
            </g>
            <path fill="#ccc" opacity=".07" filter="url(#paper)" d="M0 0H1600V1000H0Z"/>
        </svg>
    );
});
