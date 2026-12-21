export type ColombianStreetType = {
  abbr: string;
  name: string;
  plural: string;
  description: string;
  example: string;
  category: string;
};

export const COLOMBIAN_STREET_TYPES: ColombianStreetType[] = [
  { abbr: 'CL', name: 'Calle', plural: 'Calles', description: 'Vía principal que corre de oriente a occidente (en la mayoría de ciudades).', example: 'CL 44 # 52 - 165', category: 'vía principal' },
  { abbr: 'KR', name: 'Carrera', plural: 'Carreras', description: 'Vía principal que corre de norte a sur (en la mayoría de ciudades).', example: 'KR 7 # 45 - 12', category: 'vía principal' },
  { abbr: 'AV', name: 'Avenida', plural: 'Avenidas', description: 'Vía arterial de mayor jerarquía y capacidad.', example: 'AV 68 # 22 - 47', category: 'vía arterial' },
  { abbr: 'DG', name: 'Diagonal', plural: 'Diagonales', description: 'Vía que cruza en sentido diagonal respecto a calles y carreras.', example: 'DG 45 # 20 - 15', category: 'vía diagonal' },
  { abbr: 'TV', name: 'Transversal', plural: 'Transversales', description: 'Vía perpendicular a una diagonal.', example: 'TV 5 # 30 - 22', category: 'vía diagonal' },
  { abbr: 'AU', name: 'Autopista', plural: 'Autopistas', description: 'Vía de alta velocidad con accesos controlados.', example: 'AU Norte # 200 - 15', category: 'vía arterial' },
  { abbr: 'AK', name: 'Avenida Carrera', plural: 'Avenidas Carreras', description: 'Carrera de mayor jerarquía (Avenida sobre una Carrera).', example: 'AK 68 # 22 - 47', category: 'vía arterial' },
  { abbr: 'AC', name: 'Avenida Calle', plural: 'Avenidas Calles', description: 'Calle de mayor jerarquía (Avenida sobre una Calle).', example: 'AC 26 # 68 - 30', category: 'vía arterial' },
  { abbr: 'CT', name: 'Carretera', plural: 'Carreteras', description: 'Vía interurbana o de conexión regional.', example: 'CT Central # Km 5', category: 'vía regional' },
  { abbr: 'CQ', name: 'Circular', plural: 'Circulares', description: 'Vía de trazado circular o semicircular.', example: 'CQ 1 # 15 - 20', category: 'vía especial' },
  { abbr: 'CAM', name: 'Camino', plural: 'Caminos', description: 'Vía rural o de menor desarrollo.', example: 'CAM Vereda El Rosal', category: 'vía rural' },
  { abbr: 'KM', name: 'Kilómetro', plural: 'Kilómetros', description: 'Unidad de distancia utilizada en carreteras y vías interurbanas.', example: 'KM 5 Vía La Calera', category: 'referencia' },
  { abbr: 'BQ', name: 'Barrio', plural: 'Barrios', description: 'Sector o división urbana (también puede referirse a Bloque en unidades residenciales).', example: 'BQ El Prado', category: 'referencia' },
  { abbr: 'MZ', name: 'Manzana', plural: 'Manzanas', description: 'Conjunto de edificaciones delimitado por vías.', example: 'MZ 4 Casa 12', category: 'referencia' },
  { abbr: 'IN', name: 'Interior', plural: 'Interiores', description: 'Subdivisión interna de una edificación o predio.', example: 'IN 3 Apto 201', category: 'complemento' },
  { abbr: 'CV', name: 'Circunvalar', plural: 'Circunvalares', description: 'Vía que rodea o circunvala un sector de la ciudad.', example: 'CV Sur # 10 - 05', category: 'vía especial' },
];

export const COLOMBIA_DEPARTMENTS: Record<string, string[]> = {
  Amazonas: ['Leticia', 'Puerto Nariño', 'La Chorrera', 'Tarapacá'],
  Antioquia: ['Medellín', 'Bello', 'Itagüí', 'Envigado', 'Rionegro', 'Turbo', 'Apartadó', 'Caucasia', 'Sabaneta', 'La Estrella', 'Copacabana', 'Caldas', 'Barbosa', 'Girardota', 'Marinilla', 'El Carmen de Viboral', 'Santa Fe de Antioquia', 'Puerto Triunfo'],
  Arauca: ['Arauca', 'Tame', 'Saravena', 'Fortul', 'Arauquita'],
  Atlántico: ['Barranquilla', 'Soledad', 'Malambo', 'Sabanalarga', 'Galapa', 'Puerto Colombia', 'Juan de Acosta', 'Tubará', 'Luruaco', 'Suan'],
  Bolívar: ['Cartagena', 'Magangué', 'Turbaco', 'Arjona', 'El Carmen de Bolívar', 'Santa Rosa del Sur', 'Achí', 'Montecristo', 'Mompós', 'Regidor'],
  Boyacá: ['Tunja', 'Duitama', 'Sogamoso', 'Chiquinquirá', 'Paipa', 'Villa de Leyva', 'Puerto Boyacá', 'Moniquirá', 'Garagoa', 'Santa Rosa de Viterbo'],
  Caldas: ['Manizales', 'La Dorada', 'Villamaría', 'Chinchiná', 'Riosucio', 'Anserma', 'Supía', 'Neira', 'Aguadas', 'Pácora'],
  Caquetá: ['Florencia', 'San Vicente del Caguán', 'Puerto Rico', 'El Doncello', 'Morelia', 'Cartagena del Chairá'],
  Casanare: ['Yopal', 'Aguazul', 'Villanueva', 'Tauramena', 'Paz de Ariporo', 'Monterrey', 'Sabanalarga'],
  Cauca: ['Popayán', 'Santander de Quilichao', 'Timbío', 'Puerto Tejada', 'Corinto', 'Miranda', 'Padilla', 'Belalcázar'],
  Cesar: ['Valledupar', 'Aguachica', 'Bosconia', 'Codazzi', 'La Jagua de Ibirico', 'Pueblo Bello', 'Curumaní'],
  Chocó: ['Quibdó', 'Istmina', 'Tadó', 'Condoto', 'Nóvita', 'Bahía Solano', 'Juradó'],
  Córdoba: ['Montería', 'Lorica', 'Cereté', 'Sahagún', 'Montelíbano', 'Planeta Rica', 'San Carlos', 'Ayapel', 'Tierralta'],
  Cundinamarca: ['Bogotá D.C.', 'Soacha', 'Girardot', 'Zipaquirá', 'Facatativá', 'Chía', 'Fusagasugá', 'Mosquera', 'Madrid', 'Funza', 'Cajicá', 'Sibaté', 'La Calera', 'Villeta', 'Guaduas', 'Villapinzón', 'Chocontá'],
  Guainía: ['Inírida', 'Barranco Minas', 'Mapiripana'],
  Guaviare: ['San José del Guaviare', 'El Retorno', 'Miraflores'],
  Huila: ['Neiva', 'Pitalito', 'Garzón', 'La Plata', 'Campoalegre', 'Rivera', 'Agrado'],
  'La Guajira': ['Riohacha', 'Maicao', 'Uribia', 'Dibulla', 'Villanueva', 'Fonseca', 'San Juan del Cesar'],
  Magdalena: ['Santa Marta', 'Ciénaga', 'Fundación', 'Plato', 'El Banco', 'Aracataca', 'Zona Bananera'],
  Meta: ['Villavicencio', 'Acacías', 'Granada', 'Puerto López', 'San Martín', 'Cumaral', 'Restrepo', 'Guamal'],
  Nariño: ['Pasto', 'Tumaco', 'Ipiales', 'Túquerres', 'La Unión', 'Policarpa', 'Samaniego'],
  'Norte de Santander': ['Cúcuta', 'Ocaña', 'Pamplona', 'Villa del Rosario', 'Los Patios', 'El Zulia', 'Chinácota', 'Ábrego'],
  Putumayo: ['Mocoa', 'Puerto Asís', 'Villagarzón', 'Orito', 'Leguízamo'],
  Quindío: ['Armenia', 'Calarcá', 'Montenegro', 'La Tebaida', 'Quimbaya', 'Circasia'],
  Risaralda: ['Pereira', 'Dosquebradas', 'Santa Rosa de Cabal', 'La Virginia', 'Belén de Umbría', 'Pueblo Rico'],
  'San Andrés y Providencia': ['San Andrés', 'Providencia'],
  Santander: ['Bucaramanga', 'Girón', 'Floridablanca', 'Barrancabermeja', 'Piedecuesta', 'San Gil', 'Socorro', 'Vélez', 'Barbosa', 'Zapatoca', 'Puente Nacional', 'Guavatá', 'Bolívar', 'La Belleza', 'Jesús María', 'Sucre', 'Landázuri', 'Cimitarra'],
  Sucre: ['Sincelejo', 'Corozal', 'San Marcos', 'Sampués', 'Tolú', 'San Onofre', 'Coveñas'],
  Tolima: ['Ibagué', 'Espinal', 'Melgar', 'Honda', 'Mariquita', 'Chaparral', 'Líbano', 'Armero'],
  'Valle del Cauca': ['Cali', 'Buenaventura', 'Palmira', 'Tuluá', 'Buga', 'Cartago', 'Yumbo', 'Jamundí', 'Candelaria', 'La Unión', 'Florida', 'Bolívar'],
  Vaupés: ['Mitú', 'Pacoa', 'Papunahua'],
  Vichada: ['Puerto Carreño', 'La Primavera', 'Santa Rosalía'],
};


