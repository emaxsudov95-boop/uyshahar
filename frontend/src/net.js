// Real vaqt aloqasi (socket.io): do'stlar xonasi — joylashuv, chat, birga qurish va mulk yangilanishlari.
import { io } from 'socket.io-client';
import { TOKEN_KEY, socketUrl } from './api.js';

export class Net {
  constructor(hooks = {}) {
    this.hooks = hooks;
    this.socket = null;
    this.inRoom = false;
  }

  /** (Qayta) ulanish — tizimga kirganda/chiqqanda token o'zgaradi */
  connect() {
    this.disconnect();
    const url = socketUrl();
    const s = io(url || undefined, {
      auth: { token: localStorage.getItem(TOKEN_KEY) || '' },
      transports: ['websocket', 'polling'],
      reconnectionDelayMax: 10000,
    });
    const H = this.hooks;
    s.on('connect', () => {
      if (this.inRoom) s.emit('room:join');
      H.onConnect?.();
    });
    s.on('room:update', (r) => H.onRoom?.(r));
    s.on('room:online', (ids) => H.onOnline?.(ids));
    s.on('presence', (p) => H.onPresence?.(p));
    s.on('presence:leave', (p) => H.onPresenceLeave?.(p));
    s.on('chat', (m) => H.onChat?.(m));
    s.on('builder', (d) => H.onBuilder?.(d));
    s.on('property:update', (d) => H.onPropertyUpdate?.(d));
    s.on('race:record', (d) => H.onRecord?.(d));
    s.on('city:activity', (d) => H.onActivity?.(d)); // botlar va o'yinchilarning savdolari
    this.socket = s;
  }

  disconnect() {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
    }
    this.socket = null;
  }

  joinRoom() {
    this.inRoom = true;
    this.socket?.emit('room:join');
  }

  leaveRoom() {
    this.inRoom = false;
    this.socket?.emit('room:leave');
  }

  presence(p) {
    if (this.inRoom && this.socket?.connected) this.socket.volatile.emit('presence', p);
  }

  chat(text) {
    this.socket?.emit('chat', text);
  }

  builder(draft) {
    if (this.inRoom) this.socket?.emit('builder', draft);
  }
}
