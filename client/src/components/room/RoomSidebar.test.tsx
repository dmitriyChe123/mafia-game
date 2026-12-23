import { render, screen } from '@testing-library/react';
import { RoomSidebar } from './RoomSidebar';
import { VideoTile } from './VideoTile';

const players = Array.from({length:9}, (_,i) => ({id:String(i),name:'Player '+i,alive:true}));
const props: React.ComponentProps<typeof RoomSidebar> = {
    room:{id:'test', phase:'voting', adminId:'0', currentPhaseIndex:0, players},
    phaseStart:null, playerName:'Player 0', currentUserId:'0', myRole:undefined,
    currentPlayerIsDead:false, disconnectedPlayerIds:[], localStream:null, mediaError:null,
    timer:null, isPaused:false, isAdmin:true, voteTally:{}, nightActionResult:null, winner:null,
    onNightAction:jest.fn(), onVote:jest.fn(), handleLogout:jest.fn(), handleCopyId:jest.fn(),
    onPause:jest.fn(), handleRepeatPhase:jest.fn(), handleStart:jest.fn(), handleNextPhase:jest.fn(),
};

test('moderator cannot vote and is excluded from vote targets', () => {
    const {rerender} = render(<RoomSidebar {...props}/>);
    expect(screen.getByText(/Ви ведучий/)).toBeVisible();
    expect(screen.queryByRole('button',{name:/Утриматись/})).toBeNull();
    rerender(<RoomSidebar {...props} currentUserId="1" isAdmin={false}/>);
    expect(screen.queryByRole('button',{name:/Player 0/})).toBeNull();
    expect(screen.getByRole('button',{name:/Player 2/})).toBeVisible();
});

test('night explains media shutdown and tile uses only local appearance', () => {
    const {container,rerender} = render(<RoomSidebar {...props} room={{...props.room,phase:'night'}}/>);
    expect(screen.getByText(/Камери й мікрофони вимкнено/)).toBeVisible();
    const tile = {appearance:{avatar:2,frame:1,camera:3}, player:players[0],isRoomAdmin:true,stream:null};
    rerender(<VideoTile {...tile} isMe/>);
    expect(container.querySelector('svg')).toBeInTheDocument();
    expect(container.querySelector('[style*="box-shadow"]')).toBeInTheDocument();
    rerender(<VideoTile {...tile} isMe={false}/>);
    expect(container.querySelector('svg')).toBeNull();
    expect(container.querySelector('[style*="box-shadow"]')).toBeNull();
});
