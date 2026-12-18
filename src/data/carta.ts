// La carta de Ghost, tomada de la carta en QueRestó (queresto.com/ghostspecialitycoffee) el 18 de diciembre de 2026.
// precio: en pesos colombianos, sin puntos (6000 = $6.000). Si no hay precio, la línea se muestra sin él.
// Para agregar un producto, añade una línea en su categoría.
export interface Producto { nombre: string; descripcion?: string; precio?: number }
export interface Categoria { id: string; nombre: string; nota?: string; imagen?: { src: string; width: number; height: number; alt: string }; productos: Producto[] }

export const cartaIntro = {
  overline: 'LA CARTA',
  titulo: 'Lo que servimos,<br><em>taza a taza.</em>',
  texto: 'Café de especialidad, bebidas frías, repostería y panadería. Pregunta en barra por el origen del día.',
};

// Bebida de temporada. Se muestra solo si está disponible en la carta vigente (Manual de Marca v3:
// validar disponibilidad). El Pumpkin spice capuchino figura como no disponible en QueRestó.
// Para activarla: export const temporada: Producto | undefined = { nombre: '...', descripcion: '...' };
export const temporada: Producto | undefined = undefined;

export const categorias: Categoria[] = [
  {
    id: 'calientes', nombre: 'Bebidas calientes',
    imagen: { src: '/images/espresso.webp', width: 720, height: 1080, alt: 'Una taza de espresso servida en Ghost' },
    productos: [
      { nombre: 'Espresso', descripcion: 'Café de especialidad intenso y aromático, con una crema suave y persistente.' },
      { nombre: 'Americano', descripcion: 'Espresso de especialidad alargado con agua caliente, equilibrado, aromático y de sabor limpio.' },
      { nombre: 'Latte', descripcion: 'Espresso de especialidad combinado con leche vaporizada y una suave capa de espuma.' },
      { nombre: 'Capuchino', descripcion: 'Espresso, leche cremosa y una suave capa de espuma.' },
      { nombre: 'Flat White', descripcion: 'Espresso y leche sedosa, en perfecta armonía.' },
      { nombre: 'Irlandés', descripcion: 'Espresso, whisky y crema, una combinación intensa y reconfortante.' },
      { nombre: 'Dirty Chai', descripcion: 'Chai especiado con leche vaporizada y un shot de espresso, entre dulzor, especias y café.' },
    ],
  },
  {
    id: 'cafe-frio', nombre: 'Café en frío',
    productos: [
      { nombre: 'Cold Brew' },
      { nombre: 'Ice Latte', descripcion: 'Espresso de especialidad, leche fría y hielo: suave, cremoso y refrescante.' },
      { nombre: 'Frappuccino', descripcion: 'Cremoso, frío y lleno de sabor, coronado con una suave crema.' },
      { nombre: 'Granizado de café' },
      { nombre: 'Limonada de café' },
    ],
  },
  {
    id: 'frias', nombre: 'Bebidas frías',
    nota: 'También hay agua, tés y bebidas embotelladas. Pregunta en barra.',
    productos: [
      { nombre: 'Soda italiana', descripcion: 'Refrescante, burbujeante y frutal: maracuyá, lulo, mangoviche o frutos rojos.' },
      { nombre: 'Jugo natural', descripcion: 'Mango, lulo o fresa.' },
      { nombre: 'Sodas y cold brew para llevar', descripcion: 'Personalizadas y enlatadas al momento.' },
      { nombre: 'Cerveza' },
    ],
  },
  {
    id: 'postres', nombre: 'Postres',
    imagen: { src: '/images/vasca.webp', width: 467, height: 700, alt: 'Porción de tarta vasca servida en Ghost' },
    productos: [
      { nombre: 'Cheesecake / Tarta vasca', descripcion: 'Cremosa, suave y ligeramente tostada por fuera.' },
      { nombre: 'Tarta de zanahoria', descripcion: 'Esponjosa, especiada y con un delicado frosting.' },
      { nombre: 'Galleta red velvet', descripcion: 'Suave y deliciosa, con trozos de chocolate blanco.' },
      { nombre: 'Waffle bites', descripcion: 'Doraditos por fuera, suaves por dentro, perfectos para compartir.' },
    ],
  },
  {
    id: 'panaderia', nombre: 'Panadería',
    imagen: { src: '/images/croissant.webp', width: 700, height: 466, alt: 'Croissant dorado servido junto a un café' },
    productos: [
      { nombre: 'Croissant', descripcion: 'Hojaldre dorado, ligero y deliciosamente crujiente.' },
      { nombre: 'Croissant de chocolate', descripcion: 'Hojaldre dorado y crujiente con un irresistible toque de chocolate.' },
      { nombre: 'Pan de chicharrón', descripcion: 'Hojaldre crujiente con trozos de chicharrón en cada bocado.' },
      { nombre: 'Pastel de pollo o carne', descripcion: 'Masa dorada y crujiente, rellena de una preparación casera.' },
    ],
  },
];

export const precio = (valor: number) => `$${valor.toLocaleString('es-CO')}`;
