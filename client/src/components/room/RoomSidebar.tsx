import { Role, RoomState } from '../../types';
import { getCurrentPhase } from '../../game/phaseManager';
import { AdminControls } from './AdminControls';
import { LocalCamera } from './LocalCamera';
import { PlayerList } from './PlayerList';
import { ActionPanel } from './ActionPanel';

interface RoomSidebarProps {
    minuteUsed?: boolean;
    minuteBusy?: boolean;
    extendDiscussion?: () => void;
    phaseStart: number | null;
    room: RoomState;
    playerName: string;
    currentUserId: string | null;
    myRole: Role | undefined;
    currentPlayerIsDead: boolean;
    disconnectedPlayerIds: string[];
    localStream: MediaStream | null;
    mediaError: string | null;
    timer: number | null;
    isPaused: boolean;
    isAdmin: boolean;
    voteTally: Record<string, number>;
    nightActionResult: {
        type: string;
        targetUserId: string;
        result: boolean;
    } | null;
    winner: 'mafia' | 'civilians' | null;
    onNightAction: (
        type:
            | 'mafia_kill'
            | 'detective_inspect'
            | 'doctor_heal'
            | 'lover_action',
        targetUserId: string
    ) => Promise<{ ok: boolean }>;
    onVote: (
        targetUserId: string | 'skip'
    ) => Promise<{ ok: boolean }>;
    handleLogout: () => void;
    handleCopyId: () => void;
    onPause: () => void;
    handleRepeatPhase: () => void;
    handleStart: () => void;
    handleNextPhase: () => void;
}

export function RoomSidebar({
                                minuteUsed, minuteBusy, extendDiscussion,
                                phaseStart,
                                room,
                                playerName,
                                currentUserId,
                                myRole,
                                currentPlayerIsDead,
                                disconnectedPlayerIds,
                                localStream,
                                mediaError,
                                timer,
                                isPaused,
                                isAdmin,
                                voteTally,
                                nightActionResult,
                                winner,
                                onNightAction,
                                onVote,
                                handleLogout,
                                handleCopyId,
                                onPause,
                                handleRepeatPhase,
                                handleStart,
                                handleNextPhase,
                            }: RoomSidebarProps) {
    return (
        <aside className="flex w-80 shrink-0 flex-col overflow-y-auto border-l border-gray-800 bg-gray-900 p-5">
            <div>
                <div className="mb-5">
                    <button
                        onClick={handleLogout}
                        className="w-full rounded-lg border border-gray-700 bg-gray-800 py-2 text-sm text-gray-300 transition hover:border-red-700 hover:bg-red-900/30 hover:text-white"
                    >
                        🚪 Вийти з акаунта
                    </button>
                </div>

                <div className="mb-6">
                    <div className="mb-1 text-xs uppercase tracking-wider text-gray-500">
                        Код кімнати
                    </div>

                    <div className="flex items-center gap-2 break-all text-sm font-semibold text-red-400">
                        <span>{room.id}</span>

                        <button
                            aria-label="Скопіювати код кімнати" onClick={handleCopyId}
                            className="shrink-0 text-gray-400 hover:text-white"
                        >
                            📋
                        </button>
                    </div>
                </div>

                <div className="mb-6">
                    {isAdmin ? (
                        <div className="font-semibold text-yellow-400">
                            👑 Ви адміністратор
                        </div>
                    ) : (
                        <div className="font-semibold text-gray-400">
                            Ви гравець
                        </div>
                    )}
                </div>

                <div className="mb-6">
                    <div className="text-xs uppercase tracking-wider text-gray-500">
                        Поточна фаза
                    </div>

                    <div className="mt-1 text-lg font-bold text-yellow-300">
                        {
                            getCurrentPhase(
                                room
                            )?.name
                        }
                    </div>

                    {timer !== null ? (
                        <div
                            className={`mt-2 text-xl font-bold ${
                                isPaused
                                    ? 'text-yellow-400'
                                    : 'text-green-400'
                            }`}
                        >
                            {isPaused
                                ? '⏸'
                                : '⏱'}{' '}
                            {timer}s
                        </div>
                    ) : null}
                    {room.phase === 'discussion' && (minuteUsed ?
                        <p className="text-sm text-amber-200">Додаткову хвилину вже використано в цій грі</p>
                        : extendDiscussion && myRole && !currentPlayerIsDead ?
                        <button type="button" onClick={extendDiscussion}
                            disabled={minuteBusy || isPaused || !timer}
                            className="mt-2 rounded-lg border border-amber-300 px-3 py-2 text-amber-200 disabled:opacity-50">
                            +60 с для всіх · раз за гру
                        </button> : null)}
                </div>

                <div className="mb-6">
                    <div className="text-xs uppercase tracking-wider text-gray-500">
                        Ви увійшли як
                    </div>

                    <div className="mt-1 font-semibold">
                        {playerName}
                    </div>

                    {currentPlayerIsDead ? (
                        <div className="mt-1 text-xs font-bold text-red-500">
                            ☠ DEAD — мікрофон вимкнено
                        </div>
                    ) : null}
                </div>

                {room.players.length >= 9 && isAdmin && !winner ? (
                    <p className="mb-4 text-sm text-yellow-300">Ви ведучий. Керуйте фазами без участі у голосуванні.</p>
                ) : <ActionPanel
                    key={phaseStart}
                    phase={room.phase}
                    myRole={myRole}
                    myUserId={
                        currentUserId
                    }
                    isDead={
                        currentPlayerIsDead
                    }
                    players={
                        room.players.filter(p => room.players.length < 9 || p.id !== room.adminId)
                    }
                    voteTally={
                        voteTally
                    }
                    nightActionResult={
                        nightActionResult
                    }
                    winner={winner}
                    onNightAction={
                        onNightAction
                    }
                    onVote={onVote}
                />}

                <PlayerList
                    players={room.players}
                    adminId={room.adminId}
                    currentUserId={currentUserId}
                    disconnectedPlayerIds={
                        disconnectedPlayerIds
                    }
                />
            </div>

            {isAdmin ? (
                <AdminControls
                    isPaused={isPaused}
                    roomPhase={room.phase}
                    onPause={onPause}
                    onRepeatPhase={
                        handleRepeatPhase
                    }
                    onStart={handleStart}
                    onNextPhase={
                        handleNextPhase
                    }
                />
            ) : null}

            {room.phase === 'night' ? (
                <p className="p-4 text-sm text-gray-300">Ніч. Камери й мікрофони вимкнено до ранку.</p>
            ) : <LocalCamera
                localStream={localStream}
                mediaError={mediaError}
                currentPlayerIsDead={
                    currentPlayerIsDead
                }
            />}
        </aside>
    );
}