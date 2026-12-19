# Simulador de Partidos de Tenis

Aplicación web **100% estática** (HTML, CSS y JavaScript puro, sin frameworks ni librerías externas) para simular partidos de tenis punto por punto usando reglas reales.

**Demo en vivo:** https://diegolarrondo2003-gif.github.io/tennis_Simulator/

## Qué hace

- Simula **10,000 partidos** punto por punto (método Monte Carlo) con las reglas reales del tenis: `0-15-30-40`, *deuce*, ventaja (`AD`), *games*, *sets* y **tiebreak a 7 puntos** (con diferencia de 2) en todos los sets al llegar a `6-6`.
- Calcula el **porcentaje de victoria** de cada jugador, duración promedio en **sets** y **games**, porcentaje de sets decididos en tiebreak, distribución de **marcadores en sets** y el **Top de marcadores exactos** (mostrando al ganador primero y agrupando los `7-6`).
- Incluye un modo **"Simular un partido en vivo"** con marcador estilo TV animado punto por punto, indicador de saque, etiquetas dinámicas de *Break Point / Set Point / Match Point*, controles de pausa/velocidad (`1x`, `3x`, `10x`), botón para saltar al final e historial punto por punto.
- Incluye una **autoprueba integrada del motor** al pie de la página para verificar en el propio navegador la rotación de saque en tiebreak, etiquetas de presión, simetría estadística y extremos (`90% vs 90%`, `35% vs 35%`).

## Cómo usarla

1. Elige un **preset** de jugador (ATP actuales, leyendas o arquetipos) o escribe nombres personalizados para el Jugador A y el Jugador B.
2. Ajusta el **% de puntos ganados con el saque** de cada jugador con los sliders (rango de `35%` a `90%`).
   - *Nota: los porcentajes de los presets son aproximaciones orientativas.*
3. Selecciona el formato: **Mejor de 3 sets** o **Mejor de 5 sets**.
4. Presiona **Simular 10,000 partidos** para actualizar las probabilidades y distribuciones.
5. Presiona **Simular un partido en vivo** para seguir un partido completo animado punto por punto.

## Cómo probarla en local

Como no usa frameworks ni módulos ES, funciona incluso abriendo `index.html` directamente en tu navegador. Si prefieres levantar un servidor local con Python:

```bash
python3 -m http.server 8000
```

Luego abre `http://localhost:8000` en tu navegador.

## Modelo de simulación

El simulador utiliza un modelo estocástico clásico de **puntos independientes (Bernoulli)**:

- Al inicio de cada partido se sortea quién saca primero (`50/50`).
- En cada punto, el sacador gana el punto con probabilidad $p$ igual a su porcentaje de puntos ganados con el saque (y el restador lo gana con probabilidad $1 - p$), de forma independiente al punto anterior.
- En cada **game normal**, gana el primero en llegar a al menos 4 puntos con diferencia de 2 (*deuce* / ventaja).
- Al llegar a **6-6** en cualquier set, se juega un **tiebreak a 7 puntos** con diferencia de 2 y alternancia reglamentaria del saque (el primer punto lo saca el jugador en turno y luego se alterna cada 2 puntos).
- Al iniciar el siguiente set tras un tiebreak, saca primero quien recibió en el primer punto del tiebreak.

### Supuestos y limitaciones

- No distingue entre primer y segundo saque ni dobles faltas.
- No modela fatiga, presión psicológica (*clutch*), rachas ni diferencias por superficie (arcilla, dura o pasto).
- El rango de saque está acotado entre `35%` y `90%` para evitar partidos excesivamente largos o imposibles de cerrar (como `100%` vs `100%`).

## Estructura del proyecto

- `index.html`: estructura semántica y rutas relativas (`./`).
- `styles.css`: estilos *mobile-first* inspirados en un marcador de TV oscuro y gráficas en CSS puro.
- `presets.js`: presets de jugadores y valores por defecto.
- `simulator.js`: motor iterativo de reglas de tenis, simulación Monte Carlo, partido en vivo y autoprueba integrada.
- `app.js`: lógica de interfaz, eventos y animación del marcador en vivo.