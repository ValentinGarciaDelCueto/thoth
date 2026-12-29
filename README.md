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

Los documentos y las notas se guardan solo en el navegador de cada persona (IndexedDB). No se suben a ningún servidor.

## Límites

- Un PDF escaneado es una imagen: se pixela al acercarse y no se puede seleccionar su texto.
- De Word se conservan texto, títulos, listas, tablas e imágenes, pero no el diseño exacto.
- Las notas no se sincronizan entre dispositivos.

## Desarrollo

Es un solo archivo, `index.html`, sin compilación. Para probarlo en tu máquina:

```
python -m http.server
```

Y abrí http://localhost:8000. Usa [pdf.js](https://github.com/mozilla/pdf.js) y [mammoth.js](https://github.com/mwilliamson/mammoth.js) desde una CDN, así que necesita conexión.
