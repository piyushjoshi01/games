'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { API_URL } from './api';
import type { GameMode, Difficulty, Note, RoomState, PublicUser } from './types';

type Ack<T = unknown> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };
export interface Toast { id: number; text: string; tone: 'info' | 'warn' | 'love' }
export interface StartOptions { gameMode?: GameMode; wordLength?: number; difficulty?: Difficulty; challengeId?: string }

export function useRoom(code: string, token: string | null) {
  const [state, setState] = useState<RoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [fatal, setFatal] = useState<{ code: string; message: string } | null>(null);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [invalid, setInvalid] = useState<{ n: number; message: string } | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [loveBurst, setLoveBurst] = useState(0);
  const socketRef = useRef<Socket | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSent = useRef(0);
  const toastId = useRef(0);

  const toast = useCallback((text: string, tone: Toast['tone'] = 'info') => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-3), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  useEffect(() => {
    if (!token) return;
    const socket = io(API_URL, { auth: { token }, transports: ['websocket', 'polling'], reconnectionDelayMax: 4000 });
    socketRef.current = socket;

    const join = () => {
      socket.emit('join_room', { roomCode: code }, (res: Ack<{ state: RoomState }>) => {
        if (res.ok) { setState(res.data.state); setFatal(null); }
        else setFatal(res.error);
      });
    };
    socket.on('connect', () => { setConnected(true); join(); }); // (re)join on every (re)connect → latest state restored
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', (e) => { if (e.message === 'UNAUTHORIZED') setFatal({ code: 'UNAUTHORIZED', message: 'Your session expired.' }); });

    socket.on('game_state_updated', (s: RoomState & { roomCode: string }) => { if (s.roomCode === code) setState(s); });
    socket.on('player_joined', (e: { roomCode: string; player: PublicUser; reconnected: boolean }) => {
      if (e.roomCode === code) toast(e.reconnected ? `${e.player.displayName} is back` : `${e.player.displayName} joined the room`, 'love');
    });
    socket.on('player_disconnected', (e: { roomCode: string; playerId: string; reason: string }) => {
      if (e.roomCode !== code) return;
      setPartnerTyping(false);
      toast(e.reason === 'left' ? 'Your partner left the room' : 'Your partner lost connection – waiting for them…', 'warn');
    });
    socket.on('opponent_typing', (e: { roomCode: string; typing: boolean }) => {
      if (e.roomCode !== code) return;
      setPartnerTyping(e.typing);
      if (typingTimer.current) clearTimeout(typingTimer.current);
      if (e.typing) typingTimer.current = setTimeout(() => setPartnerTyping(false), 4000);
    });
    socket.on('invalid_word', (e: { roomCode: string; message: string }) => { if (e.roomCode === code) setInvalid({ n: Date.now(), message: e.message }); });
    socket.on('love_note_received', (e: { roomCode: string; note: Note }) => {
      if (e.roomCode !== code) return;
      setState((s) => (s && !s.notes.some((n) => n.id === e.note.id) ? { ...s, notes: [...s.notes, e.note].slice(-50) } : s));
      setLoveBurst((n) => n + 1);
    });
    socket.on('game_started', (e: { roomCode: string }) => { if (e.roomCode === code) setPartnerTyping(false); });

    return () => { socket.removeAllListeners(); socket.disconnect(); socketRef.current = null; if (typingTimer.current) clearTimeout(typingTimer.current); };
  }, [code, token, toast]);

  const call = useCallback(<T = unknown>(event: string, payload: object = {}) => new Promise<Ack<T>>((resolve) => {
    const s = socketRef.current;
    if (!s || !s.connected) return resolve({ ok: false, error: { code: 'OFFLINE', message: 'Reconnecting… try again in a moment.' } });
    s.timeout(8000).emit(event, { roomCode: code, ...payload }, (err: Error | null, res: Ack<T>) =>
      resolve(err ? { ok: false, error: { code: 'TIMEOUT', message: 'The server took too long to answer.' } } : res));
  }), [code]);

  const sendTyping = useCallback((typing: boolean) => {
    const now = Date.now();
    if (typing && now - lastTypingSent.current < 1500) return;
    lastTypingSent.current = typing ? now : 0;
    socketRef.current?.emit('typing', { roomCode: code, typing });
  }, [code]);

  return {
    state, connected, fatal, partnerTyping, invalid, toasts, loveBurst,
    submitWord: (word: string) => call('submit_word', { word }),
    startGame: (o: StartOptions) => call('start_game', o),
    sendNote: (message: string) => call<{ note: Note }>('send_love_note', { message }),
    requestRematch: () => call('request_rematch'),
    leave: () => call('leave_room'),
    sendTyping,
    startMatch: (gameType: 'KNOW_ME' | 'UNO', options: object) => call('start_match', { gameType, options }),
    matchAction: (matchId: string, action: object) => call('match_action', { matchId, action }),
  };
}
