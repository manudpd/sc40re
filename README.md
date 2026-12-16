# SC40RE · Marcador de pádel y tenis

Web app (PWA) para iPhone. Muestra el marcador en grande, en horizontal, y canta los puntos en español. Dos mandos Bluetooth suman los puntos:

- **Pulsar** el mando = punto para su equipo.
- **Mantener 3 segundos** = deshacer el último punto.

Gratis. Se instala desde Safari y después funciona sin conexión. No necesita App Store ni cuenta. Los partidos y los ajustes se quedan en tu iPhone: no se envían a ningún sitio.

**Abrir:** https://manudpd.github.io/sc40re/

## Funciones

- Portada con tres botones: **Empezar partido**, **Ajustes** e **Historial**. **Empezar partido** abre **Nuevo partido**: elige el formato y toca **Empezar**.
- Punto de oro, Star Point (FIP 2026: decide el 3.er iguales) o ventaja.
- 1, 3 o 5 sets. Tie-break a 7 en el 6-6. Set decisivo normal o súper tie-break a 10.
- Saque, cambios de lado, bola de set y bola de partido automáticos.
- Voz en español tras cada punto (por el altavoz del iPhone o por un altavoz Bluetooth). En **Ajustes**:
  - **Narración completa**: puntos, juegos, sets, cambios de lado, bola de set y de partido.
  - **Solo puntos**: solo el tanteo del juego («quince cero», «iguales», «ventaja Rojo»).
  - **Voz**: elige la voz en español y pruébala.
- Marcador a pantalla completa en iPhone, iPad y monitor. En iPhone, el marco sigue las esquinas de la pantalla y solo el lado de la isla deja margen.
- Pantalla siempre encendida durante el partido.
- El partido se guarda tras cada punto: si cierras la app, sigue donde estaba.
- Historial de partidos terminados.
- Si dejas vacío el nombre de un equipo, se llama como su color (por ejemplo, «Rojo»). En Paletas, el rival se llama «Negro».
- Dos estilos de marcador, en **Ajustes** (botón de la portada):
  - **Paletas** (por defecto): tarjetas que pasan sobre un panel perforado, una tarjeta grande por marcador (0, 15, 30, 40, AD). Tu equipo en rojo (puedes elegir otro color); el rival, en tarjetas negras. Panel oscuro, claro o automático (sigue el modo del iPhone).
  - **Clásico**: un bloque de color por equipo. Puedes elegir el color de los dos equipos.

## Instalar en el iPhone (una vez)

1. Abre en **Safari** https://manudpd.github.io/sc40re/
2. Toca **Compartir › Añadir a pantalla de inicio**.
3. Abre SC40RE desde el icono una vez con internet. Desde ese momento funciona sin conexión.

Las actualizaciones llegan solas: la app las descarga cuando la abres con internet.

### Publicar una versión nueva

1. Sube `VERSION` en [sw.js](sw.js).
2. `git commit` y `git push` a `main`. GitHub Pages publica en 1–2 minutos.

### Sin internet: instalar desde el PC

`npm run phone` sirve la app por la Wi-Fi de casa (HTTPS con un certificado propio) y la página explica los pasos. Esta copia es otra app: no comparte historial ni mandos con la de GitHub Pages.

## Mandos Bluetooth

### Qué comprar

El mando tiene que funcionar **solo como teclado Bluetooth (HID)** y enviar teclas normales (flechas, Av Pág / Re Pág, Intro, espacio o letras).

- **Prueba rápida:** con el mando conectado, iOS oculta el teclado de la pantalla. Si el teclado de la pantalla sigue visible, el mando no es un teclado completo y Safari no pasa sus teclas a la app.
- **Bueno (un solo botón):**
  - Flic 2 en modo teclado normal (no «Alternative keymap»). En la app de Flic, asigna a cada botón una tecla distinta. Para "mantener 3 s", activa su opción de tiempo real.
  - Botón propio: placa Seeed XIAO nRF52840, un pulsador y una batería LiPo pequeña, en una caja impresa en 3D. Funciona como teclado Bluetooth puro y cada botón envía su tecla.
- **No sirve:**
  - El mando de selfie. Envía "subir volumen" y Safari no recibe esa tecla. (Las apps nativas, como ScoreBot, sí la reciben.)
  - Los anillos de TikTok y otros mandos que imitan toques o un ratón.
  - Los mandos de "doble modo" (teclado + ratón o multimedia). Desde iOS 18.4–18.5, Safari no pasa sus teclas a la página ([WebKit 290779](https://bugs.webkit.org/show_bug.cgi?id=290779)).
- **Compra un mando, pruébalo y después compra el segundo.** Prueba en **Ajustes › Mandos Bluetooth › Prueba**: cada pulsación sale en la lista.
- **Los dos mandos tienen que enviar teclas distintas.** Si compras dos mandos iguales de dos botones, cada jugador usa un botón distinto (p. ej. Rojo el botón izquierdo y Rival el derecho).

### Configurar

1. Empareja los dos mandos en **Ajustes › Bluetooth** del iPhone.
2. Abre la app **desde el icono de la pantalla de inicio** (Safari y la app instalada guardan los datos por separado). Toca **Ajustes › Mandos Bluetooth**.
3. Toca **Asignar** en el primer equipo y pulsa su mando. Repite con el segundo.
4. En **Prueba**, pulsa cada mando y mantén cada uno 3 s. Comprueba que sale "punto" y "deshacer".

Sin asignar nada, valen las flechas: ← ↑ Re Pág = primer equipo, → ↓ Av Pág = segundo equipo.

> Si un mando no detecta "mantener", usa el botón ↶ de la pantalla para deshacer.
> Con un teclado Bluetooth conectado, iOS oculta el teclado de la pantalla en todas las apps. Apaga los mandos al terminar.

## Antes de cada partido

1. Quita el **bloqueo de rotación** del iPhone, para que gire a horizontal.
2. Quita el **modo silencio** y sube el volumen si quieres oír la voz.
3. Si la app avisa de que no mantiene la pantalla encendida: **Ajustes › Pantalla y brillo › Bloqueo automático › Nunca** (necesario en iOS anterior a 18.4).

## App nativa para iPhone (opcional)

La app nativa muestra la misma web y añade dos funciones:

- Los botones de volumen (del iPhone o de un mando selfie) sirven de mando: 1 pulsación = punto del primer equipo, 2 = punto del segundo equipo, 3 o más = deshacer.
- La pantalla siempre queda encendida durante el partido.

GitHub Actions compila la app en cada cambio ([.github/workflows/ios.yml](.github/workflows/ios.yml)). El IPA sin firmar está en la prerelease [ios-latest](https://github.com/manudpd/sc40re/releases/tag/ios-latest).

### Instalar desde Windows

1. Descarga `SC40RE.ipa` de [ios-latest](https://github.com/manudpd/sc40re/releases/tag/ios-latest).
2. Instala [Sideloadly](https://sideloadly.io). Instala también iTunes e iCloud desde la web de Apple, no desde Microsoft Store.
3. Conecta el iPhone con cable. Arrastra el IPA a Sideloadly, escribe tu Apple ID y pulsa **Start**.
4. En el iPhone, activa **Ajustes › Privacidad y seguridad › Modo de desarrollador** y reinicia.
5. En el iPhone, confía en tu Apple ID: **Ajustes › General › VPN y gestión de dispositivos**.
6. Para usar los mandos selfie, activa **Ajustes › Mandos › Mandos selfie (botón de volumen)** en la app.

> Con un Apple ID gratuito, la app deja de abrir a los 7 días. Instálala otra vez con Sideloadly (los datos se conservan). Con una cuenta de desarrollador de pago, dura 1 año.
> La app nativa guarda el historial y los mandos aparte de la PWA. Asigna los mandos otra vez.

## Desarrollo

El proyecto está en la carpeta `sc40re`:

```
git clone https://github.com/manudpd/sc40re.git
cd sc40re
npm test            # reglas de puntuación y frases de voz
npm run phone       # servidor HTTPS para instalar en el iPhone (puertos 8080 y 8443)
```

Al cambiar cualquier archivo, sube `VERSION` en [sw.js](sw.js). Si no, el iPhone sigue usando la copia guardada.

| Archivo | Contenido |
|---|---|
| [js/scoring.js](js/scoring.js) | Reglas de puntuación (funciones puras) |
| [js/voice.js](js/voice.js) | Frases en español y síntesis de voz |
| [js/presses.js](js/presses.js) | Agrupa pulsaciones de volumen (app nativa) |
| [js/app.js](js/app.js) | Pantallas, mandos, guardado, pantalla encendida |
| [css/app.css](css/app.css) | Diseño |
