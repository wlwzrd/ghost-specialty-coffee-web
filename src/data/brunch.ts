// Menú y reglas del brunch del hotel. El archivo de verdad es aws/brunch/src/menu.json,
// que también lee el servidor: así la página y el servidor nunca muestran opciones distintas.
import menu from '../../aws/brunch/src/menu.json';

export const brunch = menu;
export type Categoria = (typeof menu.categorias)[number];

export const pesos = (valor: number) => '$' + new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(valor) + ' COP';
