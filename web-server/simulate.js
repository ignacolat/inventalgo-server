const http = require('http');

const PORT = 3000;
const INTERVAL_MS = 2000; // Enviar actualización cada 2 segundos

// Ruta simulada en Buenos Aires (alrededor del Obelisco y Avenida 9 de Julio)
const startLat = -34.6037;
const startLng = -58.3816;

const routePoints = [
  { lat: -34.603738, lng: -58.381570, speed: 0, battery: 92, name: "Obelisco (Inicio)" },
  { lat: -34.604150, lng: -58.382025, speed: 3.5, battery: 91 },
  { lat: -34.604612, lng: -58.382582, speed: 5.2, battery: 91 },
  { lat: -34.605051, lng: -58.383115, speed: 8.1, battery: 91 },
  { lat: -34.605489, lng: -58.383634, speed: 11.4, battery: 90 },
  { lat: -34.605923, lng: -58.384157, speed: 12.0, battery: 90 },
  { lat: -34.606553, lng: -58.383321, speed: 5.0, battery: 90, name: "Giro en Av. de Mayo" },
  { lat: -34.607211, lng: -58.382436, speed: 7.2, battery: 89 },
  { lat: -34.607865, lng: -58.381545, speed: 10.0, battery: 89 },
  { lat: -34.608518, lng: -58.380649, speed: 11.5, battery: 89 },
  { lat: -34.608930, lng: -58.380121, speed: 6.0, battery: 88, name: "Cruce Av. 9 de Julio" },
  { lat: -34.608298, lng: -58.379268, speed: 4.8, battery: 88 },
  { lat: -34.607412, lng: -58.380482, speed: 9.3, battery: 88 },
  { lat: -34.606478, lng: -58.381735, speed: 12.5, battery: 87 },
  { lat: -34.605556, lng: -58.383021, speed: 11.8, battery: 87 },
  { lat: -34.604630, lng: -58.384299, speed: 10.2, battery: 87 },
  { lat: -34.603712, lng: -58.385580, speed: 4.5, battery: 86, name: "Giro en Av. Corrientes" },
  { lat: -34.602880, lng: -58.384590, speed: 6.2, battery: 86 },
  { lat: -34.603250, lng: -58.383120, speed: 8.5, battery: 86 },
  { lat: -34.603510, lng: -58.382090, speed: 5.0, battery: 85 },
  { lat: -34.603720, lng: -58.381580, speed: 0, battery: 85, name: "Obelisco (Fin de Ruta)" }
];

let currentIndex = 0;

function sendPoint(point) {
  const payload = JSON.stringify({
    latitude: point.lat,
    longitude: point.lng,
    speed: point.speed,
    accuracy: 3.0 + Math.random() * 5.0, // Precisión GPS simulada entre 3m y 8m
    battery: point.battery,
    timestamp: new Date().toISOString()
  });

  const options = {
    hostname: 'localhost',
    port: PORT,
    path: '/api/location',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': ByteCount(payload)
    }
  };

  const req = http.request(options, (res) => {
    let responseData = '';
    res.on('data', (chunk) => { responseData += chunk; });
    res.on('end', () => {
      if (res.statusCode === 200) {
        console.log(`[SIMULADOR] Punto ${currentIndex + 1}/${routePoints.length} enviado. ${point.name ? `(${point.name}) ` : ''}Lat: ${point.lat}, Lng: ${point.lng}`);
      } else {
        console.error(`[SIMULADOR] Error al enviar: HTTP ${res.statusCode}. Respuesta: ${responseData}`);
      }
    });
  });

  req.on('error', (e) => {
    console.error(`[SIMULADOR] Error de conexión: ${e.message}. ¿Está corriendo el servidor web en el puerto 3000?`);
  });

  req.write(payload);
  req.end();
}

function ByteCount(str) {
  return Buffer.byteLength(str, 'utf8');
}

function runSimulator() {
  console.log(`=====================================================================`);
  console.log(` Iniciando simulador de GPS...`);
  console.log(` Enviará una actualización de ubicación de forma automática cada ${INTERVAL_MS/1000}s`);
  console.log(` Asegúrate de tener abierto el Panel Web en http://localhost:${PORT}`);
  console.log(`=====================================================================`);
  
  // Enviar primer punto inmediatamente
  sendPoint(routePoints[currentIndex]);
  
  const timer = setInterval(() => {
    currentIndex = (currentIndex + 1) % routePoints.length;
    sendPoint(routePoints[currentIndex]);
    
    if (currentIndex === 0) {
      console.log(`[SIMULADOR] Ruta completada. Reiniciando bucle de simulación...`);
    }
  }, INTERVAL_MS);
}

runSimulator();
