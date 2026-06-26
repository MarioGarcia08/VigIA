# VigIA

Proyecto web local en HTML5, CSS3 y JavaScript Vanilla.

## Abrir en Visual Studio o Visual Studio Code

1. Abre la carpeta `VigIA` como proyecto.
2. Ejecuta la web con un servidor local, por ejemplo Live Server.
3. Abre `index.html`.

La aplicación carga automáticamente `data.csv`. Si abres el archivo directamente con doble clic, algunos navegadores pueden bloquear la lectura automática del CSV; en ese caso usa la opción de seleccionar CSV manualmente o ejecuta la carpeta con servidor local.

## Funciones añadidas

- El botón "Analizar estudiante del dataset" busca un estudiante existente por nombre o ID y muestra su predicción sin crear un registro nuevo.
- El botón "Añadir estudiante al dataset" crea un nuevo registro en el dataset cargado durante la sesión.
- Cada fila del historial puede seleccionarse para mostrar automáticamente el resultado de predicción.
- El resumen del dataset incluye un gráfico circular con porcentajes por riesgo.
- La sección de resultados incluye un chatbot local que genera recomendaciones personalizadas usando los indicadores concretos del estudiante seleccionado.
