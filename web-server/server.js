const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const fs = require('fs').promises;
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'db.json');

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Estado en memoria para respuestas ultra rápidas
let locationHistory = [];
let lastKnownLocation = null;

// Cargar historial al iniciar
async function initDb() {
  try {
    const data = await fs.readFile(DB_FILE, 'utf8');
    locationHistory = JSON.parse(data);
    if (locationHistory.length > 0) {
      lastKnownLocation = locationHistory[locationHistory.length - 1];
    }
    console.log(`[DB] Base de datos cargada con ${locationHistory.length} ubicaciones registradas.`);
  } catch (error) {
    if (error.code === 'ENOENT') {
      console.log('[DB] No se encontró db.json. Creando base de datos vacía...');
      await saveDb();
    } else {
      console.error('[DB] Error al cargar db.json:', error);
    }
  }
}

// Guardar historial de forma asíncrona
async function saveDb() {
  try {
    await fs.writeFile(DB_FILE, JSON.stringify(locationHistory, null, 2), 'utf8');
  } catch (error) {
    console.error('[DB] Error al guardar en db.json:', error);
  }
}

// Endpoints API para el Cliente Android y Web
app.post('/api/location', async (req, res) => {
  const { latitude, longitude, speed, accuracy, battery, timestamp } = req.body;

  if (latitude === undefined || longitude === undefined) {
    return res.status(400).json({ error: 'Faltan parámetros obligatorios: latitude y longitude' });
  }

  const point = {
    latitude: parseFloat(latitude),
    longitude: parseFloat(longitude),
    speed: speed !== undefined ? parseFloat(speed) : 0,
    accuracy: accuracy !== undefined ? parseFloat(accuracy) : 0,
    battery: battery !== undefined ? parseInt(battery) : -1,
    timestamp: timestamp || new Date().toISOString()
  };

  lastKnownLocation = point;
  locationHistory.push(point);

  // Limitar el historial en memoria/disco a 1000 puntos para optimizar rendimiento
  if (locationHistory.length > 1000) {
    locationHistory.shift();
  }

  // Notificar en tiempo real a la interfaz Web mediante WebSocket
  io.emit('location-update', point);

  // Guardar en la base de datos de manera no bloqueante
  saveDb();

  console.log(`[GPS] Nueva ubicación: Lat: ${point.latitude}, Lng: ${point.longitude}, Vel: ${point.speed} m/s, Bat: ${point.battery}%`);

  res.status(200).json({ success: true, message: 'Ubicación recibida y procesada.' });
});

app.get('/api/history', (req, res) => {
  res.json(locationHistory);
});

app.get('/api/latest', (req, res) => {
  if (!lastKnownLocation) {
    return res.status(404).json({ error: 'Aún no hay ubicaciones registradas.' });
  }
  res.json(lastKnownLocation);
});

app.post('/api/clear', async (req, res) => {
  locationHistory = [];
  lastKnownLocation = null;
  await saveDb();
  io.emit('history-cleared');
  console.log('[DB] Historial de ubicaciones borrado.');
  res.json({ success: true, message: 'Historial borrado.' });
});

// Evento de conexión de Sockets
io.on('connection', (socket) => {
  console.log(`[Socket] Nuevo cliente web conectado: ${socket.id}`);
  
  // Enviar el historial actual al conectarse para pintar la ruta previa
  socket.emit('init-history', locationHistory);
  
  socket.on('disconnect', () => {
    console.log(`[Socket] Cliente web desconectado: ${socket.id}`);
  });
});

// Iniciar servidor
initDb().then(() => {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`=============================================================`);
    console.log(` Servidor de seguimiento activo en http://localhost:${PORT}`);
    console.log(` Acceso móvil a través de IP local (Ej: http://<tu-ip>:${PORT})`);
    console.log(`=============================================================`);
  });
});
