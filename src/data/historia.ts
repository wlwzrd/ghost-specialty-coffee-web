// Recorrido "Del grano a la taza": un capítulo por etapa del café.
// Cada clip vive en public/motion/ en dos cortes: <clip>.mp4 (16:9, escritorio) y <clip>-movil.mp4 (3:4, celular),
// con su primer cuadro (-inicio.webp) y su último cuadro (-fin.webp). La Preparación tiene dos clips lado a lado; el capítulo final lleva los botones de dirección y carta.
// La portada es el primer cuadro del recorrido: el título de la web sobre la toma aérea de la finca.
export const portada = {
  overline: 'EL PEÑÓN / CALI',
  titulo: 'El café,<br>para <em>vivirlo.</em>',
  texto: 'Espresso, filtrados y algo rico para acompañar. Baja despacio y acompaña al café desde la montaña hasta tu taza.',
  pista: 'Del grano a la taza',
};

export interface Clip { nombre: string; etiqueta?: string; alt: string }
export interface Capitulo { id: string; numero: string; etapa: string; titulo: string; texto: string; clips: Clip[]; final?: boolean }

export const capitulos: Capitulo[] = [
  {
    id: 'siembra', numero: '01', etapa: 'Siembra',
    titulo: 'Todo empieza<br><em>en la tierra.</em>',
    texto: 'Nuestro café es Reserva Real: lo cultiva José Alirio Ávila en la vereda El Porvenir, en Cajibío (Cauca), a 1.760 m s. n. m. Variedad Castillo.',
    clips: [{ nombre: 'siembra', alt: 'Rama de café cargada de cerezas rojas en una finca de montaña' }],
  },
  {
    id: 'cosecha', numero: '02', etapa: 'Cosecha',
    titulo: 'A mano,<br><em>una a una.</em>',
    texto: 'José Alirio recoge solo las cerezas en su punto, maduras y rojas.',
    clips: [{ nombre: 'cosecha', alt: 'Una cereza de café recién recogida en la palma de la mano, sobre un canasto lleno' }],
  },
  {
    id: 'seleccion', numero: '03', etapa: 'Selección',
    titulo: 'Solo lo mejor<br><em>sigue.</em>',
    texto: 'Proceso lavado con fermentación: las cerezas se despulpan, el grano fermenta, se lava y se seca al sol.',
    clips: [{ nombre: 'seleccion', alt: 'Un grano de café verde secándose sobre una tabla de madera' }],
  },
  {
    id: 'tueste', numero: '04', etapa: 'Tueste',
    titulo: 'Aquí nace<br><em>el sabor.</em>',
    texto: 'Con el calor, el grano despierta su perfil: frutas deshidratadas y una acidez cítrica.',
    clips: [{ nombre: 'tueste', alt: 'Un grano de café recién tostado con un hilo de humo' }],
  },
  {
    id: 'molida', numero: '05', etapa: 'Molida',
    titulo: 'Molido<br><em>al momento.</em>',
    texto: 'La molienda cambia según el método, para sacar lo mejor de cada preparación.',
    clips: [{ nombre: 'molida', alt: 'Café recién molido en una taza dosificadora negra' }],
  },
  {
    id: 'preparacion', numero: '06', etapa: 'Preparación',
    titulo: 'Tu taza,<br><em>a tu manera.</em>',
    texto: 'Un filtrado para descubrir el origen, o un capuchino con arte latte en la barra.',
    clips: [
      { nombre: 'filtrado', etiqueta: 'Filtrado', alt: 'Café filtrándose en una V60 de cerámica blanca' },
      { nombre: 'capuchino', etiqueta: 'Capuchino', alt: 'Capuchino con arte latte en forma de tulipán' },
    ],
  },
  {
    id: 'ghost', numero: '07', etapa: 'En Ghost',
    titulo: 'Y llega<br><em>a tu mesa.</em>',
    texto: 'Entre plantas, luz cálida y el ruido de la barra, en El Peñón.',
    clips: [{ nombre: 'adentro', alt: 'El interior de Ghost, con mesas redondas de madera y un capuchino en primer plano' }],
  },
  {
    id: 'visitanos', numero: '08', etapa: 'Visítanos', final: true,
    titulo: 'Nos vemos<br><em>en Ghost.</em>',
    texto: 'Cl. 1 Oe. #2-61, El Peñón, Cali.',
    clips: [{ nombre: 'afuera', alt: 'La entrada de Ghost cubierta de plantas, vista desde arriba, con las montañas de Cali al fondo' }],
  },
];
