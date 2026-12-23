import type { Socket } from 'socket.io-client';

interface ConnectionState {
    paused: boolean;
    disconnectedPlayerIds: string[];
}

export function bindRoomJoin(
    socket: Pick<Socket, 'on' | 'off' | 'emit'>,
    roomId: string,
    refresh?: () => void,
    restore?: (state: ConnectionState) => void,
) {
    const join = () => { socket.emit('join-room', roomId); };
    socket.on('connect', join);
    if (refresh) socket.on('room-peers', refresh);
    if (restore) socket.on('room-connection-state', restore);
    return () => {
        socket.off('connect', join);
        if (refresh) socket.off('room-peers', refresh);
        if (restore) socket.off('room-connection-state', restore);
    };
}
