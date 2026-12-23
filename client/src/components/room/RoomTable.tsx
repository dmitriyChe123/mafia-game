import { Player } from '../../types';
import { VideoTile } from './VideoTile';

interface RoomTableProps {
    appearance?: unknown;
    players: Player[];
    currentUserId: string | null;
    isAdmin: boolean;
    isSmallRoom: boolean;
    loadingPlayers: boolean;
    getPlayerStream: (
        player: Player
    ) => MediaStream | null;
    handleMakeAdmin: (
        playerId: string
    ) => void;
    transferringAdminId: string | null;
    roomPhase: string;
    adminId?: string;
}

export function RoomTable({
                              appearance,
                              players,
                              currentUserId,
                              adminId,
                              isAdmin,
                              loadingPlayers,
                              getPlayerStream,
                              handleMakeAdmin,
                              transferringAdminId,
                              roomPhase,
                          }: RoomTableProps) {
    if (loadingPlayers) {
        return (
            <main className="flex min-w-0 flex-1 items-center justify-center overflow-auto p-6">
                <div className="text-gray-500">
                    Завантаження гравців...
                </div>
            </main>
        );
    }

    if (players.length === 0) {
        return (
            <main className="flex min-w-0 flex-1 items-center justify-center overflow-auto p-6">
                <div className="text-gray-500">
                    У кімнаті поки немає гравців
                </div>
            </main>
        );
    }

    const seats = [...players].sort((a,b) =>
        Number(b.id === adminId) - Number(a.id === adminId));
    return (
        <main className="salon">
            <div className="felt" aria-hidden="true"><span>♦<br/>MAFIA</span></div>
            <div className="seats" data-dense={seats.length > 8}>
                {seats.map((player, i) => {
                    const angle = (i / seats.length) * 2 * Math.PI;
                    const host = player.id === adminId;
                    return (
                        <div key={player.id} className="seat" style={{
                            left: (50 + 39 * Math.sin(angle)) + '%',
                            top: (50 - 37 * Math.cos(angle)) + '%',
                        }}>
                            <VideoTile appearance={appearance} player={player} isMe={player.id === currentUserId}
                                isRoomAdmin={host} large={host}
                                stream={getPlayerStream(player)}
                                canTransferAdmin={!host && isAdmin && roomPhase === 'lobby'}
                                onMakeAdmin={handleMakeAdmin}
                                transferringAdmin={transferringAdminId === player.id}
                            />
                        </div>
                    );
                })}
            </div>
        </main>
    );
}
