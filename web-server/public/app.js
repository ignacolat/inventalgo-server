// Variables de estado
let map;
let marker;
let routeLine;
let socket;
let currentCoords = null;
let pathCoordinates = [];

// Inicialización de la aplicación al cargar el DOM
document.addEventListener('DOMContentLoaded', () => {
  initMap();
  initSocket();
  setupEventListeners();
});

// Inicializar Mapa de Leaflet con estilo Oscuro (CartoDB DarkMatter)
function initMap() {
  // Centro por defecto en Buenos Aires (se reajustará al recibir señal)
  map = L.map('map', {
    zoomControl: true
  }).setView([-34.6037, -58.3816], 13);

  // Azulejos del mapa (CartoDB Dark Matter)
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
    subdomains: 'abcd',
    maxZoom: 20
  }).addTo(map);

  // Línea de trayecto (Polyline) con color azul neón
  routeLine = L.polyline([], {
    color: '#3b82f6',
    weight: 4,
    opacity: 0.8,
    lineJoin: 'round'
  }).addTo(map);
}

// Conectar con Socket.io
function initSocket() {
  socket = io();

  // Escuchar inicialización de historial existente
  socket.on('init-history', (history) => {
    if (history && history.length > 0) {
      pathCoordinates = history.map(p => [p.latitude, p.longitude]);
      routeLine.setLatLngs(pathCoordinates);
      
      const lastPoint = history[history.length - 1];
      updateTelemetry(lastPoint);
      updateMarker(lastPoint);
      
      // Auto-centrar en el último punto cargado
      map.setView([lastPoint.latitude, lastPoint.longitude], 16);
      document.getElementById('btn-recenter').disabled = false;
    }
  });

  // Escuchar actualizaciones de ubicación en tiempo real
  socket.on('location-update', (point) => {
    updateTelemetry(point);
    updateMarker(point);
    
    // Agregar al historial de trayecto
    pathCoordinates.push([point.latitude, point.longitude]);
    routeLine.setLatLngs(pathCoordinates);
    
    // Si es el primer punto o está centrado, mover el mapa
    if (pathCoordinates.length === 1) {
      map.setView([point.latitude, point.longitude], 16);
    }
    
    document.getElementById('btn-recenter').disabled = false;
  });

  // Escuchar cuando el servidor borra el historial
  socket.on('history-cleared', () => {
    pathCoordinates = [];
    routeLine.setLatLngs([]);
    if (marker) {
      map.removeLayer(marker);
      marker = null;
    }
    currentCoords = null;
    
    // Resetear UI
    document.getElementById('speed-value').innerText = '0.0';
    document.getElementById('battery-value').innerText = '--';
    document.getElementById('accuracy-value').innerText = '0';
    document.getElementById('coords-value').innerText = 'Esperando coordenadas...';
    document.getElementById('last-ping-time').innerText = 'N/A';
    document.getElementById('btn-recenter').disabled = true;
    
    const statusDot = document.getElementById('status-dot');
    const statusText = document.getElementById('status-text');
    statusDot.className = 'status-dot offline';
    statusText.innerText = 'Esperando señal...';
    document.querySelector('.status-section').classList.remove('active-tracking');
  });

  // Manejar estado de conexión de socket
  socket.on('connect', () => {
    console.log('Conectado al servidor de WebSocket.');
  });

  socket.on('disconnect', () => {
    const statusDot = document.getElementById('status-dot');
    statusDot.className = 'status-dot offline';
    document.getElementById('status-text').innerText = 'Servidor Desconectado';
  });
}

// Actualizar panel de telemetría lateral
function updateTelemetry(point) {
  currentCoords = [point.latitude, point.longitude];
  
  // Velocidad (convertida de m/s a km/h)
  const speedKmh = (point.speed * 3.6).toFixed(1);
  document.getElementById('speed-value').innerText = speedKmh;

  // Batería y su respectivo ícono adaptativo
  const battery = point.battery;
  const batteryValSpan = document.getElementById('battery-value');
  const batteryIcon = document.getElementById('battery-icon');
  
  if (battery !== undefined && battery >= 0) {
    batteryValSpan.innerText = battery;
    
    // Cambiar ícono según nivel
    batteryIcon.className = 'fa-solid ';
    if (battery > 85) batteryIcon.className += 'fa-battery-full';
    else if (battery > 60) batteryIcon.className += 'fa-battery-three-quarters';
    else if (battery > 35) batteryIcon.className += 'fa-battery-half';
    else if (battery > 15) batteryIcon.className += 'fa-battery-quarter';
    else batteryIcon.className += 'fa-battery-empty';
    
    // Cambiar color/clase de alerta según nivel
    const container = document.getElementById('battery-icon-container');
    if (battery <= 15) {
      container.style.color = '#ef4444'; // peligro
      container.style.background = 'rgba(239, 68, 68, 0.12)';
    } else if (battery <= 30) {
      container.style.color = '#f59e0b'; // advertencia
      container.style.background = 'rgba(245, 158, 11, 0.12)';
    } else {
      container.style.color = '#f59e0b'; // normal
      container.style.background = 'rgba(245, 158, 11, 0.12)';
    }
  } else {
    batteryValSpan.innerText = '--';
    batteryIcon.className = 'fa-solid fa-battery-three-quarters';
  }

  // Precisión
  document.getElementById('accuracy-value').innerText = Math.round(point.accuracy);

  // Coordenadas
  document.getElementById('coords-value').innerHTML = `
    Lat: ${point.latitude.toFixed(6)}<br>
    Lng: ${point.longitude.toFixed(6)}
  `;

  // Hora de actualización
  const date = new Date(point.timestamp);
  document.getElementById('last-ping-time').innerText = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  // Establecer estado como "Activo"
  const statusDot = document.getElementById('status-dot');
  const statusText = document.getElementById('status-text');
  statusDot.className = 'status-dot online';
  statusText.innerText = 'Dispositivo Activo';
  document.querySelector('.status-section').classList.add('active-tracking');
}

// Crear o mover el marcador GPS en el mapa
function updateMarker(point) {
  const latlng = [point.latitude, point.longitude];
  
  // HTML de marcador personalizado con animación de onda de pulso neón
  const customIconHtml = `
    <div class="tracker-marker">
      <div class="marker-glow"></div>
      <div class="marker-pin"></div>
    </div>
  `;

  const customIcon = L.divIcon({
    html: customIconHtml,
    className: 'custom-div-icon',
    iconSize: [40, 40],
    iconAnchor: [20, 20]
  });

  const speedKmh = (point.speed * 3.6).toFixed(1);
  const popupContent = `
    <div class="popup-details">
      <h4><i class="fa-solid fa-satellite-dish"></i> Dispositivo Rastreado</h4>
      <p><strong>Lat/Lng:</strong> ${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}</p>
      <p><strong>Velocidad:</strong> ${speedKmh} km/h</p>
      <p><strong>Batería:</strong> ${point.battery}%</p>
      <p><strong>Precisión:</strong> ${Math.round(point.accuracy)}m</p>
      <p><strong>Última act:</strong> ${new Date(point.timestamp).toLocaleTimeString()}</p>
    </div>
  `;

  if (!marker) {
    // Si el marcador no existe, se crea
    marker = L.marker(latlng, { icon: customIcon }).addTo(map);
    marker.bindPopup(popupContent, { className: 'custom-popup' });
  } else {
    // Si ya existe, se actualiza la posición y el contenido del popup
    marker.setLatLng(latlng);
    marker.setPopupContent(popupContent);
  }
}

// Configurar botones de UI
function setupEventListeners() {
  // Centrar mapa
  document.getElementById('btn-recenter').addEventListener('click', () => {
    if (currentCoords) {
      map.setView(currentCoords, 16, { animate: true });
      if (marker) {
        marker.openPopup();
      }
    }
  });

  // Borrar Historial
  document.getElementById('btn-clear-history').addEventListener('click', async () => {
    if (confirm('¿Estás seguro de que deseas borrar por completo el historial de seguimiento?')) {
      try {
        const response = await fetch('/api/clear', { method: 'POST' });
        if (!response.ok) {
          throw new Error('Error al vaciar la base de datos');
        }
      } catch (err) {
        console.error(err);
        alert('Error al borrar el historial: ' + err.message);
      }
    }
  });
}
