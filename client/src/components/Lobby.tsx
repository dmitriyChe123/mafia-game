import { NightCity } from './Auth';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { RoomState } from '../types';
import { supabase } from '../supabase';

const API =
    process.env.REACT_APP_API_URL ||
    'http://localhost:3001';

interface LobbyProps {
    onCreateRoom: (room: RoomState) => void;
}

interface BackendRoom {
    id: string;
    name: string;
    admin_id: string;
    created_by: string | null;
    room_type: string;
    room_size: string;
    status: string;
}

export default function Lobby({
                                  onCreateRoom,
                              }: LobbyProps) {
    const navigate = useNavigate();

    const [name, setName] = useState('');
    const [roomId, setRoomId] = useState('');
    const [loading, setLoading] = useState(false);

    const [roomSize, setRoomSize] =
        useState<'small' | 'large'>(
            'small'
        );

    // ==================================================
    // LOAD USER NAME
    // ==================================================

    useEffect(() => {
        const loadUserName = async () => {
            const {
                data: { user },
            } = await supabase.auth.getUser();

            if (!user) {
                return;
            }

            const metadataName =
                user.user_metadata?.name ||
                user.user_metadata?.full_name;

            if (metadataName) {
                setName(metadataName);

                localStorage.setItem(
                    'playerName',
                    metadataName
                );

                return;
            }

            const savedName =
                localStorage.getItem(
                    'playerName'
                );

            if (savedName?.trim()) {
                setName(savedName);
                return;
            }

            const emailName =
                user.email?.split('@')[0] || '';

            setName(emailName);

            localStorage.setItem(
                'playerName',
                emailName
            );
        };

        loadUserName();
    }, []);

    // ==================================================
    // LOGOUT
    // ==================================================

    const handleLogout = async () => {
        await supabase.auth.signOut();

        localStorage.removeItem(
            'roomId'
        );

        navigate('/');
    };

    // ==================================================
    // SESSION
    // ==================================================

    const getSession = async () => {
        const {
            data: { session },
        } =
            await supabase.auth.getSession();

        if (!session?.access_token) {
            throw new Error(
                'Сесія користувача не знайдена'
            );
        }

        return session;
    };

    // ==================================================
    // CREATE ROOM
    // ==================================================

    const createRoom = async () => {
        const session = await getSession();

        const playerDisplayName =
            name.trim() || 'Player';

        const response =
            await fetch(
                `${API}/rooms`,
                {
                    method: 'POST',

                    headers: {
                        'Content-Type':
                            'application/json',

                        Authorization:
                            `Bearer ${session.access_token}`,
                    },

                    body: JSON.stringify({
                        /*
                         * Room name.
                         *
                         * For now we keep the
                         * existing default.
                         */

                        name: 'Mafia Room',

                        roomSize,

                        /*
                         * Actual player name.
                         *
                         * Backend will save this
                         * into players_in_room.display_name.
                         */

                        playerName:
                        playerDisplayName,
                    }),
                }
            );

        const result =
            await response.json();

        if (
            !response.ok ||
            !result.ok
        ) {
            throw new Error(
                typeof result.error ===
                'string'
                    ? result.error
                    : 'Не вдалося створити кімнату'
            );
        }

        const backendRoom =
            result.data as BackendRoom;

        const room: RoomState = {
            id: backendRoom.id,

            players: [],

            phase: 'lobby',

            currentPhaseIndex: 0,

            adminId:
                backendRoom.admin_id ||
                session.user.id,
        };

        localStorage.setItem(
            'playerName',
            playerDisplayName
        );

        localStorage.setItem(
            'roomId',
            room.id
        );

        onCreateRoom(room);
    };

    // ==================================================
    // JOIN ROOM
    // ==================================================

    const joinRoom = async () => {
        const session = await getSession();

        const normalizedRoomId =
            roomId.trim();

        const playerDisplayName =
            name.trim() || 'Player';

        if (!normalizedRoomId) {
            throw new Error(
                'Введіть ID кімнати'
            );
        }

        // ----------------------------------------------
        // GET ROOM
        // ----------------------------------------------

        const roomResponse =
            await fetch(
                `${API}/rooms/${normalizedRoomId}`,
                {
                    method: 'GET',

                    headers: {
                        Authorization:
                            `Bearer ${session.access_token}`,
                    },
                }
            );

        const roomResult =
            await roomResponse.json();

        if (
            !roomResponse.ok ||
            !roomResult.ok
        ) {
            throw new Error(
                typeof roomResult.error ===
                'string'
                    ? roomResult.error
                    : 'Кімнату не знайдено'
            );
        }

        const backendRoom =
            roomResult.data as BackendRoom;

        // ----------------------------------------------
        // JOIN / RECONNECT
        // ----------------------------------------------

        const joinResponse =
            await fetch(
                `${API}/rooms/join`,
                {
                    method: 'POST',

                    headers: {
                        'Content-Type':
                            'application/json',

                        Authorization:
                            `Bearer ${session.access_token}`,
                    },

                    body: JSON.stringify({
                        roomId:
                        normalizedRoomId,

                        /*
                         * Current lobby name.
                         *
                         * Backend saves it as
                         * players_in_room.display_name.
                         */

                        playerName:
                        playerDisplayName,
                    }),
                }
            );

        const joinResult =
            await joinResponse.json();

        if (
            !joinResponse.ok ||
            !joinResult.ok
        ) {
            throw new Error(
                typeof joinResult.error ===
                'string'
                    ? joinResult.error
                    : 'Не вдалося приєднатися до кімнати'
            );
        }

        /*
         * waiting => lobby
         *
         * playing => night for now.
         *
         * Later, when we move the actual game
         * phase to backend, this will come from
         * the server instead of being hardcoded.
         */

        const room: RoomState = {
            id: backendRoom.id,

            players: [],

            phase:
                backendRoom.status ===
                'waiting'
                    ? 'lobby'
                    : 'night',

            currentPhaseIndex: 0,

            adminId:
            backendRoom.admin_id,
        };

        localStorage.setItem(
            'playerName',
            playerDisplayName
        );

        localStorage.setItem(
            'roomId',
            room.id
        );

        onCreateRoom(room);
    };

    // ==================================================
    // MATCHMAKING (знайти гру)
    // ==================================================

    const findMatch = async () => {
        const session = await getSession();

        const playerDisplayName =
            name.trim() || 'Player';

        const response = await fetch(
            `${API}/matchmaking/join`,
            {
                method: 'POST',

                headers: {
                    'Content-Type':
                        'application/json',

                    Authorization: `Bearer ${session.access_token}`,
                },

                body: JSON.stringify({
                    roomSize,
                }),
            }
        );

        const result =
            await response.json();

        if (
            !response.ok ||
            !result.ok
        ) {
            throw new Error(
                typeof result.error ===
                'string'
                    ? result.error
                    : 'Не вдалося знайти гру'
            );
        }

        const matchedRoomId =
            result.data.roomId as string;

        // Далі — той самий шлях, що й ручний
        // join за кодом кімнати: реєструємось
        // у players_in_room (matchmaking вже це
        // зробив), тож просто дізнаємось поточний
        // стан room і переходимо всередину.

        const roomResponse = await fetch(
            `${API}/rooms/${matchedRoomId}`,
            {
                headers: {
                    Authorization: `Bearer ${session.access_token}`,
                },
            }
        );

        const roomResult =
            await roomResponse.json();

        const backendRoom =
            roomResult.data as BackendRoom;

        const room: RoomState = {
            id: matchedRoomId,

            players: [],

            phase: 'lobby',

            currentPhaseIndex: 0,

            adminId:
            backendRoom?.admin_id,
        };

        localStorage.setItem(
            'playerName',
            playerDisplayName
        );

        localStorage.setItem(
            'roomId',
            room.id
        );

        onCreateRoom(room);
    };

    // ==================================================
    // ACTION
    // ==================================================

    const handleAction = async () => {
        if (!name.trim()) {
            alert('Введіть ім’я!');
            return;
        }

        setLoading(true);

        try {
            if (roomId.trim()) {
                await joinRoom();
            } else {
                await createRoom();
            }
        } catch (error) {
            console.error(
                'LOBBY ERROR:',
                error
            );

            alert(
                error instanceof Error
                    ? error.message
                    : 'Сталася помилка'
            );
        } finally {
            setLoading(false);
        }
    };

    const handleFindMatch =
        async () => {
            if (!name.trim()) {
                alert('Введіть ім’я!');
                return;
            }

            setLoading(true);

            try {
                await findMatch();
            } catch (error) {
                console.error(
                    'MATCHMAKING ERROR:',
                    error
                );

                alert(
                    error instanceof Error
                        ? error.message
                        : 'Сталася помилка'
                );
            } finally {
                setLoading(false);
            }
        };

    // ==================================================
    // RENDER
    // ==================================================

    return (
        <main className="noir noir-lobby">
            <NightCity />
            <nav>
                <strong>Мафія</strong>
                <div className="flex gap-5">
                    <button className="noir-link" onClick={() => navigate('/dashboard')} disabled={loading}>Кабінет</button>
                    <button className="noir-link" onClick={handleLogout} disabled={loading}>Вийти</button>
                </div>
            </nav>
            <section className="noir-panel" aria-labelledby="lobby-title">
                <div className="noir-caption">Ігровий клуб</div>
                <h1 id="lobby-title">Лобі</h1>
                <form onSubmit={event => { event.preventDefault(); handleAction(); }}>
                    <label>Ім’я за столом
                        <input type="text" placeholder="Ваше ім’я" value={name}
                            onChange={e => setName(e.target.value)} disabled={loading} required />
                    </label>
                    {!roomId.trim() && (
                        <fieldset>
                            <legend>Розмір столу</legend>
                            <div className="noir-sizes">
                                {(['small', 'large'] as const).map(size => (
                                    <button key={size} type="button" onClick={() => setRoomSize(size)}
                                        disabled={loading} aria-pressed={roomSize === size}>
                                        <b>{size === 'small' ? 8 : 11}</b> гравців
                                    </button>
                                ))}
                            </div>
                        </fieldset>
                    )}
                    <label>Код запрошення <span>для входу до друзів</span>
                        <input type="text" placeholder="Код кімнати" value={roomId} autoComplete="off"
                            onChange={e => setRoomId(e.target.value)} disabled={loading} />
                    </label>
                    <button type="submit" disabled={loading} className="noir-primary">
                        {loading ? 'Зачекайте…' : roomId.trim() ? 'Приєднатися' : 'Створити кімнату'}
                    </button>
                </form>
                {!roomId.trim() && (
                    <button className="noir-find" onClick={handleFindMatch} disabled={loading}>
                        Знайти відкриту гру
                    </button>
                )}
            </section>
        </main>
    );
}
