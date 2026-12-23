import {fireEvent,render,screen} from '@testing-library/react';
import AvatarCrop,{constrain} from './AvatarCrop';

test('фото завжди заповнює коло у портретній і альбомній орієнтації',()=>{
    expect(constrain(800,400,{x:500,y:-50,zoom:1})).toEqual({x:128,y:0,zoom:1});
    expect(constrain(400,800,{x:500,y:-500,zoom:2})).toEqual({x:128,y:-384,zoom:2});
    expect(constrain(400,400,{x:-10,y:15,zoom:4})).toEqual({x:-10,y:15,zoom:4});
});

test('не приймає документ або завелике фото',()=>{
    const crop=jest.fn();
    render(<AvatarCrop onCrop={crop}/>);
    for (const file of [new File(['bad'],'file.svg',{type:'image/svg+xml'}),
        new File([new Uint8Array(11*1024*1024)],'big.jpg',{type:'image/jpeg'})]) {
        fireEvent.change(screen.getByLabelText('Файл аватара'),{target:{files:[file]}});
        expect(screen.getByRole('alert')).toHaveTextContent('до 10 МБ');
        expect(crop).not.toHaveBeenCalled();
    }
});