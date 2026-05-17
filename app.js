import { initializeApp } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-app.js";
import { getDatabase, ref, onValue, set, update } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyDU3Dv_rGA6g9dPXJ3o2t94oYEm3gBKqRE",
  authDomain: "kwizz-gcs17.firebaseapp.com",
  databaseURL: "https://kwizz-gcs17-default-rtdb.firebaseio.com",
  projectId: "kwizz-gcs17",
  storageBucket: "kwizz-gcs17.firebasestorage.app",
  messagingSenderId: "721332063633",
  appId: "1:721332063633:web:dbf521a0b1b381d95d9e30"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const salaRef = ref(db, 'sesiones_en_vivo/sala_1234');

let miRol = "";
let desuscribirEscuchadorSala = null;

const seccionRol = document.getElementById('seccion-rol');
const seccionJuego = document.getElementById('seccion-juego');
const tituloRol = document.getElementById('titulo-rol');
const indicadorEstado = document.getElementById('indicador-estado');
const tiempoJugador = document.getElementById('tiempo-jugador');
const botonesRespuesta = document.querySelectorAll('.btn-respuesta');

onValue(ref(db, 'sesiones_en_vivo/sala_1234/participantes'), (snapshot) => {
    const data = snapshot.val();
    const nombres = ['david', 'salomon', 'josafat', 'asa'];
    nombres.forEach(nombre => {
        const botonElement = document.getElementById(`rol-${nombre}`);
        if (botonElement) {
            botonElement.disabled = (data?.[nombre]?.conectado === true);
        }
    });
});

document.querySelectorAll('.btn-rol').forEach(btn => {
  btn.addEventListener('click', (e) => {
    const seleccionado = e.target.getAttribute('data-rol');
    update(ref(db, `sesiones_en_vivo/sala_1234/participantes/${seleccionado}`), { conectado: true })
      .then(() => {
        miRol = seleccionado;
        seccionRol.style.display = 'none';
        seccionJuego.style.display = 'block';
        tituloRol.textContent = miRol.toUpperCase();
        iniciarSincronizacion();
      })
      .catch(() => alert("Error de conexión."));
  });
});

document.getElementById('btn-cambiar-perfil').addEventListener('click', () => {
    if (!miRol) return;
    if (desuscribirEscuchadorSala) desuscribirEscuchadorSala();

    update(ref(db, `sesiones_en_vivo/sala_1234/participantes/${miRol}`), { conectado: false, respuesta_actual: "" })
        .then(() => {
            miRol = "";
            seccionJuego.style.display = 'none';
            seccionRol.style.display = 'block';
        });
});

function iniciarSincronizacion() {
  desuscribirEscuchadorSala = onValue(salaRef, (snapshot) => {
    const data = snapshot.val();
    if (!data || miRol === "") return;

    const estaActiva = (data.estado === "activa");
    const yaRespondio = !!data.participantes?.[miRol]?.respuesta_actual;
    
    tiempoJugador.textContent = data.tiempo_restante !== undefined ? `${data.tiempo_restante}s` : '--';

    if (estaActiva && !yaRespondio) {
      indicadorEstado.textContent = "¡SELECCIONA UNA OPCIÓN!";
      indicadorEstado.style.borderColor = "#fbbf24";
      indicadorEstado.style.color = "#fbbf24";
      botonesRespuesta.forEach(btn => { btn.disabled = false; btn.style.opacity = "1"; });
    } else {
      botonesRespuesta.forEach(btn => { btn.disabled = true; btn.style.opacity = "0.2"; });
      indicadorEstado.style.borderColor = "#1e293b";
      indicadorEstado.style.color = "white";
      
      if (yaRespondio && estaActiva) {
        indicadorEstado.textContent = "Respuesta enviada. Esperando...";
      } else if (data.estado === "finalizada") {
        indicadorEstado.textContent = "Tiempo agotado.";
      } else {
        indicadorEstado.textContent = "Esperando la siguiente pregunta...";
      }
    }
  });
}

botonesRespuesta.forEach(btn => {
  btn.addEventListener('click', (e) => {
    if (!miRol) return;
    const opcion = e.target.getAttribute('data-opcion');
    set(ref(db, `sesiones_en_vivo/sala_1234/participantes/${miRol}/respuesta_actual`), opcion)
      .then(() => {
        botonesRespuesta.forEach(b => b.disabled = true);
      });
  });
});