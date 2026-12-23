# Cuatro Voces

App para aprender tu voz: abre una partitura SATB en PDF digital, separa las cuatro voces, las toca resaltando nota y sílaba, y crea un video o un PDF de cada una.

## Publicar en GitHub Pages
1. Crea un repositorio público, por ejemplo `cuatro-voces`.
2. **Add file > Upload files** y arrastra todo lo que hay dentro de esta carpeta, incluida la carpeta `lib`.
3. **Commit changes**.
4. **Settings > Pages > Branch: main, / (root) > Save**.
5. En unos minutos queda en `https://TU-USUARIO.github.io/cuatro-voces/`.

## Usar un himno nuevo
Toca **Abrir PDF**. Se guarda en tu aparato; no hace falta GitHub.

## Compartir himnos con todo el coro (opcional)
1. En la app: **Cambiar himno > Abrir otra partitura**. Escúchala y corrige lo que haga falta.
2. **Cambiar himno > Compartir mi lista con el coro > Descargar himnos.js**.
3. Sube ese archivo al repositorio; reemplaza al anterior.

## Archivos
- `himnos.js`: los himnos que ve todo el coro. Es el único que cambia normalmente.
- `lector.js`: lee el PDF. `partitura.js`: dibuja. `audio.js`: suena. `video.js`: crea videos. `app.js`: botones y pantallas.
- `lib/`: piezas de terceros (ver `LICENCIAS.txt`).
