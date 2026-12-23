import { bindRoomJoin } from './bindRoomJoin';

test('joins once on connect and reconnect, then removes the listener', () => {
    const events = new EventTarget();
    const socket = {
        on: jest.fn((event, handler) => events.addEventListener(event, handler)),
        off: jest.fn((event, handler) => events.removeEventListener(event, handler)),
        emit: jest.fn(),
    };
    const release = bindRoomJoin(socket as unknown as Parameters<typeof bindRoomJoin>[0], 'abc');
    const connect = () => events.dispatchEvent(new Event('connect'));
    connect();
    expect(socket.emit.mock.calls).toEqual([['join-room', 'abc']]);
    connect();
    expect(socket.emit.mock.calls[1]).toEqual(['join-room', 'abc']);
    release();
    connect();
    expect(socket.emit).toHaveBeenCalledTimes(2);
});
