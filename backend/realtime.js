// Real vaqt (socket.io): do'stlar xonasi kanali — joylashuv (shaharda bir-birini ko'rish),
// chat va birga uy qurish (quruvchi sozlamalari hammaga darhol yetib boradi).
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import User from './models/User.js';
import Room from './models/Room.js';

let io = null;
const online = new Map(); // room code -> Map(userId -> name)

export function onlineInRoom(code) {
  return [...(online.get(code)?.keys() || [])];
}

export function emitRoom(code, event, data) {
  io?.to('room:' + code).emit(event, data);
}

export function emitAll(event, data) {
  io?.emit(event, data);
}

export function initRealtime(httpServer, origins) {
  io = new Server(httpServer, { cors: { origin: origins, credentials: true }, pingInterval: 20000 });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(); // mehmon: faqat umumiy xabarlarni oladi
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      socket.data.user = await User.findById(payload.id).select('name room');
    } catch {
      /* noto'g'ri token — mehmon sifatida */
    }
    next();
  });

  io.on('connection', (socket) => {
    const leave = () => {
      const code = socket.data.room;
      const u = socket.data.user;
      if (!code || !u) return;
      online.get(code)?.delete(String(u._id));
      socket.to('room:' + code).emit('presence:leave', { id: String(u._id) });
      io.to('room:' + code).emit('room:online', onlineInRoom(code));
      socket.leave('room:' + code);
      socket.data.room = null;
    };

    socket.on('room:join', async () => {
      // Baza bir lahza uzilsa ham xato serverni yiqitmasin
      try {
        const u = socket.data.user;
        if (!u) return;
        const fresh = await User.findById(u._id).select('name room');
        const room = fresh?.room && (await Room.findById(fresh.room));
        if (!room) return;
        leave();
        socket.data.room = room.code;
        socket.join('room:' + room.code);
        if (!online.has(room.code)) online.set(room.code, new Map());
        online.get(room.code).set(String(u._id), u.name);
        io.to('room:' + room.code).emit('room:online', onlineInRoom(room.code));
      } catch (e) {
        console.error('room:join xatosi:', e.message);
      }
    });

    socket.on('room:leave', leave);

    // joylashuv: { x, y, z, ry, mode } — sekundiga bir necha marta
    socket.on('presence', (p) => {
      const code = socket.data.room;
      const u = socket.data.user;
      if (!code || !u || typeof p !== 'object') return;
      socket.to('room:' + code).volatile.emit('presence', {
        id: String(u._id),
        name: u.name,
        x: +p.x || 0,
        y: +p.y || 0,
        z: +p.z || 0,
        ry: +p.ry || 0,
        mode: String(p.mode || 'walk').slice(0, 10),
        color: +p.color || 0,
        look: Number.isInteger(p.look) && p.look >= 0 && p.look < 10 ? p.look : -1, // City Mall'da kiyilgan kiyim
      });
    });

    socket.on('chat', (text) => {
      const code = socket.data.room;
      const u = socket.data.user;
      if (!code || !u) return;
      const t = String(text || '').trim().slice(0, 300);
      if (t) io.to('room:' + code).emit('chat', { name: u.name, text: t, at: Date.now() });
    });

    // birga qurish: quruvchi sozlamalari xonadagilarga
    socket.on('builder', (draft) => {
      const code = socket.data.room;
      const u = socket.data.user;
      if (!code || !u || typeof draft !== 'object') return;
      socket.to('room:' + code).emit('builder', { name: u.name, id: String(u._id), draft });
    });

    socket.on('disconnect', leave);
  });
  return io;
}
