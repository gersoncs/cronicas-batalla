import { initializeApp } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-app.js";
import { getDatabase, ref, onValue, update, get } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-database.js";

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
const progresoRef = ref(db, 'progreso_diario');

let intervaloControl = null;
let todosListos = false;
let salaData = null;
let progresoData = null;

function obtenerFechaActual() {
    const d = new Date();
    const anio = d.getFullYear();
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${anio}-${mes}-${dia}`;
}

document.getElementById('input-csv').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
            const updates = {};
            results.data.forEach((fila, index) => {
                updates[`pregunta_${index + 1}`] = {
                    texto: fila.pregunta,
                    opciones: { A: fila.a, B: fila.b, C: fila.c, D: fila.d },
                    respuesta_correcta: fila.correcta.trim().toUpperCase()
                };
            });
            update(ref(db, 'banco_preguntas/set_semana_1'), updates)
                .then(() => alert("Archivo procesado en la base de datos."))
                .catch(err => alert("Error: " + err.message));
        }
    });
});

document.getElementById('btn-fijar-pregunta').addEventListener('click', () => {
    detenerTemporizadorLocal();
    const num = document.getElementById('num-pregunta').value;
    
    update(salaRef, {
        pregunta_actual: parseInt(num),
        estado: "esperando",
        tiempo_restante: parseInt(document.getElementById('tiempo-limite').value),
        "participantes/david/respuesta_actual": "",
        "participantes/salomon/respuesta_actual": "",
        "participantes/josafat/respuesta_actual": "",
        "participantes/asa/respuesta_actual": ""
    });
});

document.getElementById('btn-iniciar').addEventListener('click', () => {
    if (!todosListos) return;
    detenerTemporizadorLocal();
    const segundosIniciales = parseInt(document.getElementById('tiempo-limite').value);
    
    update(salaRef, { estado: "activa", tiempo_restante: segundosIniciales });

    let tiempoContador = segundosIniciales;
    intervaloControl = setInterval(() => {
        tiempoContador--;
        if (tiempoContador <= 0) {
            detenerTemporizadorLocal();
            update(salaRef, { tiempo_restante: 0, estado: "finalizada" });
            procesarCalificacionAutomatica();
        } else {
            update(salaRef, { tiempo_restante: tiempoContador });
        }
    }, 1000);
});

document.getElementById('btn-detener').addEventListener('click', () => {
    detenerTemporizadorLocal();
    update(salaRef, { estado: "finalizada" });
    procesarCalificacionAutomatica();
});

document.getElementById('btn-reiniciar-puntos').addEventListener('click', () => {
    if (confirm("Confirmar reinicio total de contadores a cero.")) {
        const fechaActual = obtenerFechaActual();
        const base = { puntaje_obtenido: 0, preguntas_correctas: 0 };
        const updates = {
            [`progreso_diario/david/${fechaActual}`]: base,
            [`progreso_diario/salomon/${fechaActual}`]: base,
            [`progreso_diario/josafat/${fechaActual}`]: base,
            [`progreso_diario/asa/${fechaActual}`]: base
        };
        update(ref(db), updates);
    }
});

function detenerTemporizadorLocal() {
    if (intervaloControl) {
        clearInterval(intervaloControl);
        intervaloControl = null;
    }
}

async function procesarCalificacionAutomatica() {
    const salaSnap = await get(salaRef);
    const sData = salaSnap.val();
    if (!sData) return;

    const pSnap = await get(ref(db, `banco_preguntas/set_semana_1/pregunta_${sData.pregunta_actual}`));
    const pData = pSnap.val();
    if (!pData) return;

    const fechaActual = obtenerFechaActual();
    const nombres = ['david', 'salomon', 'josafat', 'asa'];

    for (const nombre of nombres) {
        const resp = sData.participantes?.[nombre]?.respuesta_actual || "";
        if (resp === pData.respuesta_correcta && resp !== "") {
            const prgRef = ref(db, `progreso_diario/${nombre}/${fechaActual}`);
            const prgSnap = await get(prgRef);
            const actual = prgSnap.val() || { puntaje_obtenido: 0, preguntas_correctas: 0 };
            
            await update(prgRef, {
                puntaje_obtenido: actual.puntaje_obtenido + 100,
                preguntas_correctas: actual.preguntas_correctas + 1
            });
        }
    }
}

function renderizarInterfaz() {
    if (!salaData) return;

    document.getElementById('info-estado').textContent = 
        `Estado: ${salaData.estado.toUpperCase()} | Reloj: ${salaData.tiempo_restante ?? '--'}`;

    get(ref(db, `banco_preguntas/set_semana_1/pregunta_${salaData.pregunta_actual}`)).then((pSnap) => {
        const p = pSnap.val();
        document.getElementById('solucion-correcta').textContent = p ? `Solución correcta: ${p.respuesta_correcta}` : '';
    });

    const nombres = ['david', 'salomon', 'josafat', 'asa'];
    let listos = 0;
    
    nombres.forEach(n => {
        if (salaData.participantes?.[n]?.conectado) listos++;
    });

    const btnIniciar = document.getElementById('btn-iniciar');
    const msg = document.getElementById('msg-espera');
    
    if (listos === 4) {
        todosListos = true;
        btnIniciar.disabled = false;
        msg.textContent = "Equipos listos para iniciar.";
        msg.style.color = "#10b981";
    } else {
        todosListos = false;
        btnIniciar.disabled = true;
        msg.textContent = `Pendiente por conexiones (${listos}/4)`;
        msg.style.color = "#ef4444";
    }

    const lista = document.getElementById('lista-respuestas');
    lista.innerHTML = '';
    const fechaActual = obtenerFechaActual();

    nombres.forEach(idJugador => {
        const dt = salaData.participantes?.[idJugador] || {};
        const li = document.createElement('li');
        const estadoTxt = dt.conectado ? "En línea" : "Desconectado";
        const res = dt.respuesta_actual || (dt.conectado ? "--" : "--");
        const pts = progresoData?.[idJugador]?.[fechaActual]?.puntaje_obtenido || 0;
        
        let boton = dt.conectado ? `<button class="btn-liberar" data-liberar="${idJugador}">Expulsar</button>` : "";

        li.innerHTML = `
            <div>
                <b>${idJugador.toUpperCase()}</b> (${estadoTxt}) 
                <span style="color: #fbbf24; margin-left: 10px;">[${pts} pts]</span>
                <br>Respuesta enviada: <strong style="font-size: 1.2rem;">${res}</strong>
            </div>
            <div>${boton}</div>
        `;
        
        if (dt.respuesta_actual) {
            li.style.borderLeftColor = "#10b981";
        } else if (dt.conectado) {
            li.style.borderLeftColor = "#fbbf24";
        }
        lista.appendChild(li);
    });

    document.querySelectorAll('.btn-liberar').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const id = e.target.getAttribute('data-liberar');
            update(ref(db, `sesiones_en_vivo/sala_1234/participantes/${id}`), { conectado: false, respuesta_actual: "" });
        });
    });
}

onValue(salaRef, (snapshot) => {
    salaData = snapshot.val();
    renderizarInterfaz();
});

onValue(progresoRef, (snapshot) => {
    progresoData = snapshot.val();
    renderizarInterfaz();
});