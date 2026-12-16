// Botón de volumen (mandos selfie): todos los mandos envían lo mismo, así que cuenta pulsaciones seguidas.
// Pulsaciones a menos de 450 ms forman un grupo. Al cerrarse: 1 = punto del equipo 0, 2 = del equipo 1, 3 o más = deshacer.
export function pressGroups({ point, undo }) {
  let n = 0, timer;
  return {
    press() {
      n++;
      clearTimeout(timer);
      timer = setTimeout(() => { const c = n; n = 0; c > 2 ? undo() : point(c - 1); }, 450);
    },
    // Al salir del marcador o pasar a segundo plano: el grupo a medias se descarta.
    reset() { clearTimeout(timer); n = 0; },
  };
}
