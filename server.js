import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT) || 3000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.svg': 'image/svg+xml',
};

// In-memory rooms for online / LAN multiplayer (max 8 slots per room)
const rooms = new Map();

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(code) ? makeRoomCode() : code;
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
  if (safePath === '/' || safePath === '\\') safePath = '/index.html';

  const filePath = path.join(PUBLIC_DIR, safePath);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
});

// Minimal RFC 6455 WebSocket handler (no external dependencies)
server.on('upgrade', (req, socket) => {
  if ((req.headers.upgrade || '').toLowerCase() !== 'websocket') {
    socket.destroy();
    return;
  }
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }

  const accept = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11', 'binary')
    .digest('base64');

  socket.write(
    [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '\r\n',
    ].join('\r\n')
  );

  const client = {
    id: crypto.randomUUID().slice(0, 8),
    socket,
    roomCode: null,
    name: 'Player',
    buffer: Buffer.alloc(0),
  };

  socket.on('data', (chunk) => {
    client.buffer = Buffer.concat([client.buffer, chunk]);
    while (true) {
      const frame = decodeWsFrame(client.buffer);
      if (!frame) break;
      client.buffer = client.buffer.subarray(frame.totalLength);
      if (frame.opcode === 0x8) {
        socket.end();
        return;
      }
      if (frame.opcode === 0x9) {
        sendWsFrame(socket, frame.payload, 0xA);
        continue;
      }
      if (frame.opcode === 0x1) {
        try {
          const msg = JSON.parse(frame.payload.toString('utf8'));
          handleWsMessage(client, msg);
        } catch {
          // Ignore malformed JSON
        }
      }
    }
  });

  socket.on('close', () => cleanupClient(client));
  socket.on('error', () => cleanupClient(client));

  sendJson(client, { type: 'welcome', clientId: client.id });
});

function handleWsMessage(client, msg) {
  if (msg.type === 'create_room') {
    cleanupClient(client);
    const code = makeRoomCode();
    client.name = String(msg.name || 'Host').slice(0, 16);
    client.unlockedWeapons = Array.isArray(msg.unlockedWeapons) ? msg.unlockedWeapons : null;
    client.roomCode = code;
    rooms.set(code, {
      code,
      hostId: client.id,
      clients: [client],
      settings: msg.settings || {},
      inGame: false,
      playerInventories: new Map(), // peerId -> Set<weaponId> | null (free mode)
    });
    sendJson(client, { type: 'room_created', code, clientId: client.id, peers: getPeers(rooms.get(code)) });
  } else if (msg.type === 'join_room') {
    const code = String(msg.code || '').toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) {
      sendJson(client, { type: 'room_error', message: `Room "${code}" not found.` });
      return;
    }
    if (room.inGame) {
      sendJson(client, { type: 'room_error', message: 'Match already in progress.' });
      return;
    }
    if (room.clients.length >= 8) {
      sendJson(client, { type: 'room_error', message: 'Room is full (max 8 players).' });
      return;
    }
    cleanupClient(client);
    client.name = String(msg.name || 'Player').slice(0, 16);
    client.unlockedWeapons = Array.isArray(msg.unlockedWeapons) ? msg.unlockedWeapons : null;
    client.roomCode = code;
    room.clients.push(client);
    broadcastRoom(room, { type: 'room_peers', code, hostId: room.hostId, peers: getPeers(room) });
  } else if (msg.type === 'leave_room') {
    cleanupClient(client);
  } else if (msg.type === 'relay') {
    const room = rooms.get(client.roomCode);
    if (!room) return;
    if (msg.payload && msg.payload.kind === 'match_start') {
      room.inGame = true;
      room.playerInventories = new Map();
      const rules = msg.payload.rules || {};
      const freeMode = rules.arsenalMode === 'all';
      if (Array.isArray(msg.payload.players)) {
        for (const p of msg.payload.players) {
          if (p.peerId && !p.isBot) {
            if (freeMode && !rules.enforceProgression) {
              room.playerInventories.set(p.peerId, null);
            } else {
              const peerClient = room.clients.find((c) => c.id === p.peerId);
              const peerList =
                (peerClient && Array.isArray(peerClient.unlockedWeapons) && peerClient.unlockedWeapons) ||
                (Array.isArray(p.unlockedWeapons) ? p.unlockedWeapons : p.loadout || ['shot']);
              const allowed = new Set(peerList);
              allowed.add('shot');
              room.playerInventories.set(p.peerId, allowed);
            }
          }
        }
      }
    } else if (msg.payload && msg.payload.kind === 'match_end') {
      room.inGame = false;
    } else if (msg.payload && msg.payload.kind === 'turn_action') {
      const act = msg.payload.action;
      if (act === 'weapon' || act === 'fire') {
        const inv = room.playerInventories && room.playerInventories.get(client.id);
        const wId = msg.payload.weaponId;
        if (inv instanceof Set && wId && !inv.has(wId)) {
          sendJson(client, { type: 'room_error', message: `Weapon "${wId}" is locked for your profile.` });
          return;
        }
      }
    }
    broadcastRoom(room, { type: 'relay', from: client.id, payload: msg.payload }, msg.includeSelf ? null : client.id);
  }
}

function getPeers(room) {
  return room.clients.map((c) => ({
    id: c.id,
    name: c.name,
    isHost: c.id === room.hostId,
    unlockedWeapons: c.unlockedWeapons || null,
  }));
}

function broadcastRoom(room, obj, excludeId = null) {
  for (const c of room.clients) {
    if (excludeId && c.id === excludeId) continue;
    sendJson(c, obj);
  }
}

function cleanupClient(client) {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;
  room.clients = room.clients.filter((c) => c.id !== client.id);
  if (room.clients.length === 0) {
    rooms.delete(room.code);
    return;
  }
  if (room.hostId === client.id) {
    room.hostId = room.clients[0].id;
  }
  broadcastRoom(room, { type: 'room_peers', code: room.code, hostId: room.hostId, peers: getPeers(room) });
}

function sendJson(client, obj) {
  if (client.socket.destroyed) return;
  sendWsFrame(client.socket, Buffer.from(JSON.stringify(obj), 'utf8'), 0x1);
}

function sendWsFrame(socket, payload, opcode = 0x1) {
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  socket.write(Buffer.concat([header, payload]));
}

function decodeWsFrame(buf) {
  if (buf.length < 2) return null;
  const opcode = buf[0] & 0x0f;
  const masked = (buf[1] & 0x80) !== 0;
  let payloadLen = buf[1] & 0x7f;
  let offset = 2;

  if (payloadLen === 126) {
    if (buf.length < 4) return null;
    payloadLen = buf.readUInt16BE(2);
    offset = 4;
  } else if (payloadLen === 127) {
    if (buf.length < 10) return null;
    payloadLen = Number(buf.readBigUInt64BE(2));
    offset = 10;
  }

  const maskLen = masked ? 4 : 0;
  if (buf.length < offset + maskLen + payloadLen) return null;

  let payload = Buffer.from(buf.subarray(offset + maskLen, offset + maskLen + payloadLen));
  if (masked) {
    const mask = buf.subarray(offset, offset + 4);
    for (let i = 0; i < payload.length; i++) {
      payload[i] ^= mask[i % 4];
    }
  }
  return { opcode, payload, totalLength: offset + maskLen + payloadLen };
}

server.listen(PORT, () => {
  console.log(`TankShell server running at http://localhost:${PORT}`);
});
