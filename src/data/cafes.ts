// Café para llevar: las referencias en grano que se venden en Ghost (bolsas de 250 g).
// Fuente: "Perfiles y trazabilidad de los cafés" (18 dic 2026) y las etiquetas de cada bolsa.
// Orden: de menor a mayor precio (precios de Mario, 19 dic 2026).
// Solo se publica lo verificado; los datos "por confirmar" de la ficha se dejan fuera.
// Fotos en public/images/cafes/<id>-480.webp y <id>-800.webp (proporción 2:3).
export interface Dato { etiqueta: string; valor: string }
export interface CafeLlevar {
  id: string;
  marca: string;
  nombre: string;
  edicion?: string;
  notas?: string;
  datos: Dato[];
  peso: string;
  precio: number; // en pesos colombianos, sin puntos (30000 = $30.000)
  alt: string;
}

export const cafesIntro = {
  overline: 'CAFÉ PARA LLEVAR',
  titulo: 'Un poco de Ghost,<br><em>en casa.</em>',
  texto: 'Nuestros cafés en grano, en bolsas de 250 g. Cuéntanos cómo preparas tu café en casa y te orientamos para elegir.',
};

export const cafes: CafeLlevar[] = [
  {
    id: 'castillo-reserva-real', marca: 'Azafé', nombre: 'Castillo Reserva Real',
    notas: 'Frutas deshidratadas y acidez cítrica.',
    datos: [
      { etiqueta: 'Productor', valor: 'José Alirio Ávila, Reserva Real' },
      { etiqueta: 'Origen', valor: 'Vereda El Porvenir, Cajibío, Cauca · 1.760 m s. n. m.' },
      { etiqueta: 'Variedad', valor: 'Castillo' },
      { etiqueta: 'Proceso', valor: 'Lavado con fermentación' },
    ],
    peso: '250 g', precio: 30000, alt: 'Bolsa de café Azafé Castillo de 250 g sobre granos de café',
  },
  {
    id: 'bourbon-rosado', marca: 'Ghost', nombre: 'Bourbon Rosado',
    notas: 'Frutos amarillos, panela, miel y anís.',
    datos: [
      { etiqueta: 'Origen', valor: 'Cajibío, Cauca' },
      { etiqueta: 'Variedad', valor: 'Bourbon Rosado' },
      { etiqueta: 'Tueste', valor: 'Medio' },
    ],
    peso: '250 g', precio: 50000, alt: 'Bolsa de café Ghost Bourbon Rosado de 250 g sobre granos de café',
  },
  {
    id: 'entre-velas', marca: 'Entre Velas', nombre: 'Mezcla navideña', edicion: 'Edición navideña',
    datos: [
      { etiqueta: 'Mezcla', valor: '70 % Bourbon Rosado lavado, 30 % Papayo lavado' },
    ],
    peso: '250 g', precio: 65000, alt: 'Bolsa de café Entre Velas, edición navideña, de 250 g',
  },
  {
    id: 'typica-natural', marca: 'Ghost × Azafé', nombre: 'Typica Natural', edicion: 'Edición navideña',
    notas: 'Cacao, frutos amarillos y nueces. Acidez málica y tartárica, cuerpo medio y sedoso.',
    datos: [
      { etiqueta: 'Caficultor', valor: 'Alejandro Girón, finca Calimita' },
      { etiqueta: 'Origen', valor: 'El Darién, Valle del Cauca · 1.600 m s. n. m.' },
      { etiqueta: 'Variedad', valor: 'Typica' },
      { etiqueta: 'Proceso', valor: 'Natural' },
    ],
    peso: '250 g', precio: 75000, alt: 'Bolsa de café Ghost por Azafé Typica Natural, edición navideña, de 250 g',
  },
  {
    id: 'laurina-lavado', marca: 'Azafé', nombre: 'Laurina Lavado',
    notas: 'Naranja, miel y piña.',
    datos: [
      { etiqueta: 'Productor', valor: 'Eduar Muñoz, finca Pensilvania' },
      { etiqueta: 'Origen', valor: 'San Agustín, Huila · 1.765 m s. n. m.' },
      { etiqueta: 'Variedad', valor: 'Laurina' },
      { etiqueta: 'Proceso', valor: 'Lavado' },
    ],
    peso: '250 g', precio: 130000, alt: 'Bolsa de café Azafé Laurina Lavado de 250 g sobre granos de café',
  },
];
