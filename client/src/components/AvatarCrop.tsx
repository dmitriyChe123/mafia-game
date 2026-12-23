import { useEffect, useRef, useState } from 'react';
import './AvatarCrop.css';

const size = 256;
const initial = {x:0, y:0, zoom:1};

export function constrain(width:number, height:number, view:typeof initial) {
    const scale = size * view.zoom / Math.min(width, height);
    const clamp = (offset:number, length:number) => {
        const edge = (length * scale - size) / 2;
        return edge <= 0 ? 0 : Math.max(-edge, Math.min(edge, offset));
    };
    return {x:clamp(view.x,width), y:clamp(view.y,height), zoom:view.zoom};
}

export default function AvatarCrop({onCrop}:{onCrop:(jpeg:string)=>void}) {
    const input = useRef<HTMLInputElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const drag = useRef<{id:number,x:number,y:number}|null>(null);
    const [file, setFile] = useState<File>();
    const [image, setImage] = useState<HTMLImageElement>();
    const [view, setView] = useState(initial);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!file) return;
        let active = true;
        const url = URL.createObjectURL(file);
        const photo = new Image();
        photo.src = url;
        photo.decode().then(() => {
            if (!active) return;
            if (!photo.naturalWidth || !photo.naturalHeight || photo.naturalWidth * photo.naturalHeight > 32000000) {
                setError('Виберіть фото до 32 мегапікселів.');
                setFile(undefined);
                return;
            }
            setImage(photo);
        }).catch(() => {
            if (active) {
                setError('Не вдалося прочитати фото.');
                setFile(undefined);
            }
        });
        return () => {active=false; URL.revokeObjectURL(url)};
    }, [file]);

    useEffect(() => {
        if (!image) return;
        const ctx = canvas.current?.getContext('2d');
        if (!ctx) return;
        const scale = size * view.zoom / Math.min(image.naturalWidth, image.naturalHeight);
        const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
        ctx.fillStyle = '#121c28';
        ctx.fillRect(0,0,size,size);
        ctx.save();
        ctx.beginPath();
        ctx.arc(size/2,size/2,size/2,0,2*Math.PI);
        ctx.clip();
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(image,(size-w)/2 + view.x,(size-h)/2 + view.y,w,h);
        ctx.restore();
    }, [image, view]);

    function reset() {
        drag.current = null;
        setFile(undefined);
        setImage(undefined);
        setView(initial);
        setError('');
    }

    function apply() {
        if (!canvas.current) return;
        for (const quality of [.92,.84,.72,.55]) {
            const jpeg = canvas.current.toDataURL('image/jpeg',quality);
            if (jpeg.startsWith('data:image/jpeg;base64,') && jpeg.length <= 90000) {
                onCrop(jpeg);
                reset();
                return;
            }
        }
        setError('Не вдалося стиснути фото. Виберіть інше.');
    }

    function move(x:number, y:number) {
        if (image) setView(v=>constrain(image.naturalWidth,image.naturalHeight,{...v,x:v.x+x,y:v.y+y}));
    }

    return <div className="avatarCrop">
        <input hidden type="file" accept="image/jpeg,image/png,image/webp" ref={input}
            aria-label="Файл аватара" onChange={e=>{
                const chosen = e.target.files?.[0];
                e.target.value = '';
                if (!chosen) return;
                reset();
                if (!['image/jpeg','image/png','image/webp'].includes(chosen.type) || !chosen.size || chosen.size>10*1024*1024) {
                    setError('Виберіть JPG, PNG або WebP до 10 МБ.');
                    return;
                }
                setFile(chosen);
            }}/>
        <button type="button" onClick={()=>input.current?.click()}>{file?'Вибрати інше фото':'Завантажити своє фото'}</button>
        {error && <p role="alert">{error}</p>}
        {file && !image && <p role="status">Обробка фото…</p>}
        {image && <>
            <canvas tabIndex={0} ref={canvas} width={size} height={size} aria-label="Переміщення фото стрілками або перетягуванням"
                onPointerDown={e=>{
                    if (!e.isPrimary || e.button!==0) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY};
                }}
                onPointerMove={e=>{
                    const start = drag.current;
                    if (!start || start.id!==e.pointerId) return;
                    const ratio = size/e.currentTarget.getBoundingClientRect().width;
                    move((e.clientX-start.x)*ratio,(e.clientY-start.y)*ratio);
                    start.x=e.clientX;
                    start.y=e.clientY;
                }}
                onLostPointerCapture={()=>{drag.current=null}}
                onKeyDown={e=>{
                    const deltas:Record<string,[number,number]>={ArrowUp:[0,-5],ArrowDown:[0,5],ArrowLeft:[-5,0],ArrowRight:[5,0]};
                    if (deltas[e.key]) {e.preventDefault();move(...deltas[e.key]);}
                }}/>
            <p>Перетягніть фото або посуньте стрілками.</p>
            <label>Масштаб · {Math.round(view.zoom*100)}%
                <input type="range" min="1" max="4" step=".01" value={view.zoom} onChange={e=>{
                    const zoom = e.target.valueAsNumber;
                    const ratio = zoom/view.zoom;
                    setView(constrain(image.naturalWidth,image.naturalHeight,{zoom,x:view.x*ratio,y:view.y*ratio}));
                }}/>
            </label>
            <button type="button" onClick={apply}>Застосувати фото</button>
            <button type="button" onClick={reset}>Скасувати</button>
        </>}
    </div>;
}