import { ActionPanel } from './components/room/ActionPanel';
import { fireEvent, render, screen } from '@testing-library/react';
import { AdminControls } from './components/room/AdminControls';
import { bindRoomJoin } from './bindRoomJoin';

test('admin can restart a finished game', () => {
    const start = jest.fn();
    render(<AdminControls roomPhase="end" isPaused={false} onStart={start}
        onPause={jest.fn()} onNextPhase={jest.fn()} onRepeatPhase={jest.fn()} />);
    fireEvent.click(screen.getByRole('button', {name: /Зіграти ще раз/}));
    expect(start).toHaveBeenCalledTimes(1);
});

test('refreshes after successful joins and receives the current connection pause', () => {
    const handlers = new Map();
    const socket = {
        on: (event: string, handler: Function) => handlers.set(event, handler),
        off: (event: string) => handlers.delete(event),
        emit: jest.fn(),
    };
    const refresh = jest.fn();
    const restore = jest.fn();
    const release = bindRoomJoin(socket as unknown as Parameters<typeof bindRoomJoin>[0], 'r', refresh, restore);
    for (const paused of [true, false]) {
        handlers.get('connect')();
        handlers.get('room-peers')([]);
        const state = {paused, disconnectedPlayerIds: paused ? ['b'] : []};
        handlers.get('room-connection-state')(state);
        expect(restore).toHaveBeenLastCalledWith(state);
    }
    expect(refresh).toHaveBeenCalledTimes(2);
    release();
    expect(handlers.size).toBe(0);
});

test('same phase keeps submitted action, a new phase resets it', async () => {
    const panel = (start: number) => <ActionPanel key={start} phase="night" myRole="lover"
        myUserId="a" isDead={false} players={[{id:'b', name:'B', alive:true}]}
        voteTally={{}} nightActionResult={null} winner={null}
        onNightAction={async () => ({ok:true})} onVote={jest.fn()} />;
    const { rerender } = render(panel(1));
    fireEvent.click(screen.getByRole('button', {name: 'B'}));
    await screen.findByText(/Дію передано/);
    rerender(panel(1));
    expect(screen.getByText(/Дію передано/)).toBeInTheDocument();
    rerender(panel(2));
    expect(screen.getByText(/Заблокувати нічну дію/)).toBeInTheDocument();
});
