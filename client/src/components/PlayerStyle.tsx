import type { CSSProperties } from 'react';

export const colors = ['transparent','#efc67e','#8cdccc','#d8a2dc','#ff857e','#a7c9ff'];
export const finishes = ['Без рамки','Золото','Малахіт','Аметист','Рубін','Сапфір'];
export const aliases = ['Детектив','Діва','Дон','Леді','Агент','Привид'];
const safe = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < colors.length ? v : 0;
export function readStyle(raw: unknown) {
    const s = raw as Record<string, unknown> | null;
    return { avatar:safe(s?.avatar), frame:safe(s?.frame), camera:safe(s?.camera) };
}
export function cameraStyle(index:number): CSSProperties {
    const color = colors[safe(index)];
    return index ? {boxShadow:`inset 0 0 0 3px ${color}, inset 0 0 22px ${color}55`} : {};
}
export function Portrait({avatar,frame}:{avatar:number;frame:number}) {
    const a = safe(avatar);
    const tint = ['#eab774','#f2897b','#78cbbb','#bc9cd8','#92b6e0','#d1d4cd'][a];
    const ink = '#101621';
    return <svg viewBox="0 0 120 120" width="100%" aria-hidden="true" style={{borderRadius:'50%',display:'block'}}>
        <rect width="120" height="120" fill={tint}/>
        <circle cx="69" cy="49" r="39" fill="#fff2ce" opacity=".52"/>
        <path d="M0 86V50h9v13h6V39h7v-9h2v9h5v25h56V49h10v12h5V35h7v13h7v-9h6v60Z" fill={ink} opacity=".28"/>
        <g fill={ink} transform={a===2 || a===3 ? 'translate(120 0) scale(-1 1)' : undefined}>
            <path d="M2 120Q6 94 38 89L47 75 40 53Q34 25 60 24Q83 23 81 53L86 64 80 66 77 79 64 81 72 88Q108 94 117 120Z"/>
            <path fill={tint} d="M45 82L62 96 68 90 78 120H61Z"/>
            <path d="M56 91L69 95 67 100 74 120H66L63 101Z"/>
            <path fill={tint} d="M71 54L80 53 76 57Z"/>
            {a%2===0 && a!==4 && <g transform={a===2?'rotate(-9 60 45)':'rotate(7 60 45)'}>
                <path d="M30 44L37 16Q40 11 55 17L77 14Q84 14 89 44Z"/>
                <path d="M33 34L87 32 89 42 31 44Z" fill={tint}/>
                <ellipse cx="60" cy="45" rx="51" ry="6"/>
            </g>}
            {(a===1 || a===3) && <>
                <path d="M80 37Q72 12 47 19Q29 23 29 50T18 86Q32 92 53 77L48 51Q68 54 80 37Z"/>
                <path d="M44 53Q49 58 44 68Q39 58 44 53M71 70L80 69 76 73Z" fill={tint}/>
                {a===3 && <path d="M12 49L39 18 65 9 94 26 109 33Z"/>}
            </>}
            {a===2 && <path d="M79 70Q70 66 65 73L79 71 87 73 82 68Z"/>}
            {a===4 && <path d="M39 52L88 49 82 61 65 61 60 55 41 55Z" stroke={tint} strokeWidth="2"/>}
            {a===5 && <><path d="M20 92Q25 9 59 11Q94 10 99 96Z"/><path fill={tint} d="M41 52L56 57 53 60ZM78 52L65 57 69 60Z"/></>}
        </g>
        {!!safe(frame) && <g stroke={colors[frame]} fill="none"><circle cx="60" cy="60" r="57" strokeWidth="6"/><circle cx="60" cy="60" r="51"/></g>}
    </svg>;
}
