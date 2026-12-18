// Datos generales del negocio: enlaces, dirección y redes. Cambia aquí y se actualiza en toda la web.
export const sitio = {
  nombre: 'Ghost Specialty Coffee & Brew Bar',
  descripcion: 'Ghost Specialty Coffee & Brew Bar. Espresso, filtrados, repostería y cocina en El Peñón, Cali.',
  carta: '/carta',
  pedidos: 'https://queresto.com/ghostspecialitycoffee/',
  instagram: 'https://www.instagram.com/ghost_specialty_coffee/',
  direccion: ['Cl. 1 Oe. #2-61', 'El Peñón, Cali'],
  mapa: 'https://www.google.com/maps/search/?api=1&query=Ghost+Specialty+Coffee+Cl.+1+Oe.+2-61+Cali',
  // Ubicación para el mapa de OpenStreetMap en /visitanos. Aproximada: confirmar con el punto exacto del local.
  coordenadas: { lat: 3.4497, lon: -76.5427 },
  horario: [
    { dias: 'Lunes a viernes', horas: '6:00 a. m. a 9:00 p. m.' },
    { dias: 'Sábados y domingos', horas: '6:00 a. m. a 10:00 p. m.' },
  ],
  colorTema: '#f7f3ea',
};

// Páginas del menú. Cada una vive en src/pages/ y Amplify la sirve sin .html (ver amplify-redirects.json).
export const navegacion = [
  { href: '/', texto: 'Inicio' },
  { href: '/cafe', texto: 'Café' },
  { href: '/reposteria', texto: 'Repostería' },
  { href: '/cocina', texto: 'Cocina' },
  { href: '/visitanos', texto: 'Visítanos' },
];
