// Textos de las páginas y sus secciones. Los saltos de línea de los títulos van como <br> y el énfasis como <em>.
export const barra = {
  overline: 'DETRÁS DE LA BARRA',
  titulo: 'De cerca,<br><em>taza a taza.</em>',
  texto: 'Así se encuentra la leche con el espresso. Mira un momento de nuestra barra, sin sonido y a tu ritmo.',
  poster: { src: '/images/vertido.webp', width: 394, height: 700, alt: 'Vertido de leche sobre el espresso' },
  video: '/images/vertido.mp4',
  videoLabel: 'El vertido de leche sobre el espresso',
};

export const cafe = {
  overline: 'CAFÉ PARA LLEVAR',
  titulo: 'Un poco de Ghost,<br><em>en casa.</em>',
  texto: 'Encuentra café para preparar en casa y pregunta por las referencias, la molienda y las presentaciones disponibles en barra.',
};

export const cocina = {
  overline: 'COCINA DE GHOST',
  titulo: 'De la barra<br><em>a la mesa.</em>',
  texto: 'Una pausa al mediodía. Consulta el almuerzo y las preparaciones del día en nuestra carta.',
  imagen: { src: '/images/almuerzo.webp', width: 1536, height: 1024, alt: 'Almuerzo servido con acompañamientos en Ghost' },
};


// Encabezados de las páginas internas.
export const paginas = {
  cafe: { overline: 'CAFÉ', titulo: 'Del cafetal<br><em>a la barra.</em>', texto: 'Café de origen, preparado con calma en nuestra barra y listo para llevar a casa.', descripcion: 'El café de Ghost Specialty Coffee: origen Reserva Real del Cauca, preparaciones en barra y café para llevar.' },
  reposteria: { overline: 'REPOSTERÍA Y PANADERÍA', titulo: 'Algo para<br><em>acompañar.</em>', texto: 'Tortas, galletas y panadería para acompañar el café, de la mañana a la noche.', descripcion: 'Repostería y panadería de Ghost Specialty Coffee en El Peñón, Cali: tarta vasca, torta de zanahoria, croissants y más.' },
  cocina: { overline: 'COCINA', titulo: 'La cocina<br><em>de Ghost.</em>', texto: 'Una pausa al mediodía, con preparaciones del día.', descripcion: 'La cocina de Ghost Specialty Coffee en El Peñón, Cali: almuerzos y preparaciones del día.' },
  visitanos: { overline: 'VISÍTANOS', titulo: 'Nos vemos<br><em>en Ghost.</em>', texto: 'Entre plantas y luz cálida, en el barrio El Peñón de Cali.', descripcion: 'Dirección, horario y mapa de Ghost Specialty Coffee en El Peñón, Cali.' },
};

// Tarjetas al final de la portada que llevan a cada página.
export const explora = {
  overline: 'EXPLORA GHOST',
  titulo: 'Sigue<br><em>el recorrido.</em>',
  tarjetas: [
    { href: '/cafe', titulo: 'Café', texto: 'El origen y la barra', imagen: { src: '/motion/filtrado-fin.webp', width: 1280, height: 720, alt: 'Café filtrándose en una V60' }, ilustrativa: true },
    { href: '/reposteria', titulo: 'Repostería', texto: 'Algo para acompañar', imagen: { src: '/images/vasca.webp', width: 467, height: 700, alt: 'Porción de tarta vasca' } },
    { href: '/cocina', titulo: 'Cocina', texto: 'De la barra a la mesa', imagen: { src: '/images/almuerzo.webp', width: 1536, height: 1024, alt: 'Almuerzo servido en Ghost' } },
    { href: '/visitanos', titulo: 'Visítanos', texto: 'El Peñón, Cali', imagen: { src: '/motion/afuera-fin.webp', width: 1280, height: 720, alt: 'La entrada de Ghost cubierta de plantas' }, ilustrativa: true },
  ],
};
