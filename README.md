<h1 align="center">Thoth</h1>

<p align="center">
  <img src="ibis.png" alt="Ibis, el ave de Thoth, dibujado con caracteres ASCII" width="800">
</p>

Mesa de lectura. Lector de PDF y Word sobre una mesa virtual. Las hojas se reparten por la mesa o se juntan en un solo bloque, con zoom nítido y post-its.

**Usar ahora:** https://valentingarciadelcueto.github.io/thoth/

## Qué hace

- Abre archivos PDF y Word (.docx).
- Zoom de hasta 50.000 %: las letras se vuelven a dibujar en cada nivel y no se pixelan.
- **Mesa:** cada hoja suelta. Se arrastran con el mouse y su lugar queda guardado.
- **Libro:** todas las hojas en un solo bloque, una por vez. El bloque también se arrastra.
- Post-its de texto o escritos a mano.
- **Vincular:** une un texto del documento con su notita. Un clic en el texto la muestra o la oculta.
- Lápiz, resaltador, borrador, deshacer y rehacer.

## Atajos

| Tecla | Acción |
|---|---|
| V | Mano |
| M | Mover hoja |
| N | Nota |
| T | Vincular texto a una notita |
| L | Lápiz |
| R | Resaltar |
| B | Borrar trazos |
| ← → | Pasar de hoja |
| Espacio | Hoja siguiente |
| Ctrl + rueda | Zoom |
| Ctrl + 0 | Ver todo |
| Ctrl + Z / Ctrl + Y | Deshacer / rehacer |

## Privacidad

Tus archivos no salen de tu computadora. Los documentos y las notas se guardan solo en tu navegador (IndexedDB) y no se suben a ningún servidor.

- La página no carga nada de terceros: las librerías y la letra están en este repositorio.
- Una política de seguridad (CSP) le impide conectarse a otros servidores para mandar datos.
- Si compartís la computadora y el usuario del navegador, la otra persona puede ver tus documentos. Los borrás en **Mis documentos → Quitar**.

## Límites

- Un PDF escaneado es una imagen: se pixela al acercarse y no se puede seleccionar su texto.
- De Word se conservan texto, títulos, listas, tablas e imágenes, pero no el diseño exacto.
- Las notas no se sincronizan entre dispositivos.

## Desarrollo

Sin compilación: `index.html` (estructura y estilo), `app.js` (la aplicación) y `lib/` (librerías). Para probarlo en tu máquina:

```
python -m http.server
```

Y abrí http://localhost:8000. No funciona abriendo `index.html` con doble clic.

Usa [pdf.js](https://github.com/mozilla/pdf.js) 6.5.438, [mammoth.js](https://github.com/mwilliamson/mammoth.js) 1.13.1 y la letra [VT323](https://fonts.google.com/specimen/VT323). Sus licencias están en `lib/LICENCIAS.txt`.
