/** Localidades y barrios por ciudad (extraído de Direccion.html). */
export const LOCALIDADES_DATA: Record<string, Record<string, string[]>> = {
            'Bogotá D.C.': {
                'Usaquén': ['Santa Bárbara', 'Country Club', 'Torca', 'Verbenal', 'Colina Campestre', 'Cedritos'],
                'Chapinero': ['Chapinero Alto', 'Zona G', 'El Chicó', 'Chapinero Central', 'Quinta Camacho'],
                'Santa Fe': ['Las Nieves', 'La Macarena', 'La Candelaria', 'La Merced', 'San Diego'],
                'San Cristóbal': ['San Cristóbal Centro', 'La Victoria', '20 de Julio', 'La Esperanza'],
                'Usme': ['Usme Centro', 'Gran Yomasa', 'Alfonso López', 'El Uval'],
                'Tunjuelito': ['Tunjuelito Centro', 'San Carlos', 'Sabaneta', 'San Benito'],
                'Bosa': ['Bosa Centro', 'Bosa Nova', 'El Recreo', 'Bosa La Estación', 'El Progreso'],
                'Kennedy': ['Kennedy Central', 'Timbiras', 'Castilla', 'Carvajal', 'Américas', 'Alcalá'],
                'Fontibón': ['Fontibón Centro', 'Modelia', 'Hayuelos', 'El Tiempo', 'Garcés Navas'],
                'Engativá': ['Engativá Centro', 'Ciudad Belén', 'Minuto de Dios', 'Bolivia', 'Álamos'],
                'Suba': ['Suba Centro', 'Niza', 'Tibabuyes', 'La Gaitana', 'Spring', 'Colina'],
                'Barrios Unidos': ['Los Andes', '12 de Octubre', 'Modelo Norte', 'La Aurora'],
                'Teusaquillo': ['Teusaquillo Centro', 'La Soledad', 'Palermo', 'La Soledad Norte'],
                'Los Mártires': ['Los Mártires Centro', 'Santa Isabel', 'Ricaurte'],
                'Antonio Nariño': ['Restrepo', 'San Fernando', '20 de Julio', 'Miranda'],
                'Puente Aranda': ['Puente Aranda Centro', 'Ciudad Montes', 'Américas', 'El Recreo'],
                'La Candelaria': ['La Candelaria Centro', 'Las Aguas', 'Egipto'],
                'Rafael Uribe Uribe': ['Quiroga', 'Molinos', 'Danubio', 'Mariscal Sucre'],
                'Ciudad Bolívar': ['Ciudad Bolívar Centro', 'Arborizadora', 'Lucero', 'Ismael Perdomo'],
                'Sumapaz': ['Sumapaz Centro']
            },
            'Medellín': {
                'Comuna 1 - Popular': ['Manrique', 'Caracolí', 'La Isla', 'Santa Cruz'],
                'Comuna 2 - Santa Cruz': ['Pedregal', 'La América', 'El Raizal'],
                'Comuna 3 - Manrique': ['Manrique Centro', 'Berlín', 'Campo Valdés'],
                'Comuna 4 - Aranjuez': ['Aranjuez Centro', 'Campestre', 'Buenos Aires'],
                'Comuna 5 - Castilla': ['Castilla Centro', 'El Raizal', 'Moscú'],
                'Comuna 6 - Doce de Octubre': ['Doce de Octubre', 'La Mansión', 'Granizal'],
                'Comuna 7 - Robledo': ['Robledo Centro', 'Palermo', 'Olaya'],
                'Comuna 8 - Villa Hermosa': ['Villa Hermosa Centro', 'La Francia', 'Las Palmas'],
                'Comuna 9 - Buenos Aires': ['Buenos Aires Centro', 'Los Laderones', 'Los Cerros'],
                'Comuna 10 - La Candelaria': ['La Candelaria Centro', 'Centro', 'Boston'],
                'Comuna 11 - Laureles': ['Laureles Centro', 'Estadio', 'Belén'],
                'Comuna 12 - La América': ['La América Centro', 'Simón Bolívar', 'Calasanz'],
                'Comuna 13 - San Javier': ['San Javier Centro', 'El Pesebre', 'La ladera'],
                'Comuna 14 - El Poblado': ['El Poblado Centro', 'Provenza', 'Manila', 'Patio Bonito'],
                'Comuna 15 - El Guayabal': ['El Guayabal Centro', 'Los Balsos', 'Trinidad'],
                'Comuna 16 - Belén': ['Belén Centro', 'La Mota', 'Nueva Villa de Aburrá', 'La Palma']
            },
            'Cali': {
                'Comuna 1': ['Centro', 'San Ignacio', 'San Nicolás'],
                'Comuna 2': ['San Antonio', 'El Peñón', 'Granada'],
                'Comuna 3': ['Santa Fe', 'Granada', 'El Empedrado'],
                'Comuna 4': ['San Fernando', 'El Retiro', 'San Fernando Nuevo'],
                'Comuna 5': ['Ciudad Jardín', 'Granada', 'El Cedro'],
                'Comuna 6': ['Tequendama', 'La Flora', 'Belalcázar'],
                'Comuna 7': ['El Ingenio', 'La Base', 'Santa Elena'],
                'Comuna 8': ['Cañaveralejo', 'Lipaya', 'Alfonso López'],
                'Comuna 9': ['Pasoancho', 'Alfonso López', 'Potrero Grande'],
                'Comuna 10': ['Alameda', 'Sucre', 'Chapinero'],
                'Comuna 11': ['Chapinero', 'Obrero', 'Univalle'],
                'Comuna 12': ['Chipichape', 'Flora Industrial', 'Santa Mónica'],
                'Comuna 13': ['Meléndez', 'Universidades', 'Juanambú'],
                'Comuna 14': ['Juanambú', 'Santa Isabel', 'Vipasa'],
                'Comuna 15': ['Desepaz', 'Menga', 'Caney'],
                'Comuna 16': ['Siloe', 'El Diamante', 'El Retiro'],
                'Comuna 17': ['Calimio', 'El Calvario', 'Marroquín'],
                'Comuna 18': ['Aguablanca', 'Mariano Ramos', 'El Recreo'],
                'Comuna 19': ['Alfonso López', 'Mundo Nuevo', 'Barrio Nuevo'],
                'Comuna 20': ['Caney', 'La Buitrera', 'Pance'],
                'Comuna 21': ['Pance', 'La Vorágine', 'La Cumbre'],
                'Comuna 22': ['Navarro', 'Yumbo', 'La Candelaria']
            },
            'Barranquilla': {
                'Norte': ['El Prado', 'Alto Prado', 'Villa Country', 'Villa Santos'],
                'Centro': ['Centro Histórico', 'San Roque', 'Barrio Abajo', 'El Carmen'],
                'Sur': ['Villa Katanga', 'La Playa', 'Las Nieves', 'Modelo'],
                'Occidente': ['Modelo', 'Los Nogales', 'La Victoria', '7 de Abril'],
                'Oriente': ['Villa Roberto', 'La Concepción', 'La Sierrita', 'Boston']
            },
            'Cartagena': {
                'Histórica': ['Centro', 'Getsemaní', 'San Diego', 'Santa Cruz', 'La Matuna'],
                'Norte': ['Bocagrande', 'Castillogrande', 'Laguito', 'El Cabrero'],
                'Sur': ['Crespo', 'Marbella', 'La Boquilla', 'Cielo Mar', 'El Pozón'],
                'Industrial': ['Mamonal', 'Arjona', 'Olaya Herrera', 'El Bosque']
            },
            'Bucaramanga': {
                'Centro': ['Centro', 'García Rovira', 'La Playa'],
                'Norte': ['Cabecera del Llano', 'Pan de Azúcar', 'Real de Minas'],
                'Sur': ['San Francisco', 'La Aurora', 'Conucos'],
                'Occidente': ['Occidental', 'Mejoras Públicas', 'Conjunto Cúcuta']
            },
            'Cúcuta': {
                'Centro': ['Centro', 'Barrio Blanco', 'La Playa'],
                'Norte': ['Norte', 'La Riviera', 'Los Patios'],
                'Sur': ['Sur', 'La Victoria', 'El Recreo'],
                'Oriente': ['Oriental', 'San Luis', 'La Esperanza']
            },
            'Pereira': {
                'Centro': ['Centro', 'Cuba', 'El Jardín'],
                'Norte': ['Norte', 'Pina', 'Bosques de San Nicolás'],
                'Sur': ['Sur', 'Cerritos', 'Aures'],
                'Oriente': ['Oriente', 'Álamos', 'Villa Olímpica']
            },
            'Manizales': {
                'Centro': ['Centro', 'Los Agustinos', 'San José'],
                'Norte': ['Norte', 'Palermo', 'Chipre'],
                'Sur': ['Sur', 'La Aurora', 'La Enea'],
                'Occidente': ['Occidente', 'Milán', 'La Estrella']
            },
            'Ibagué': {
                'Centro': ['Centro', 'La Pola', 'Ferrer'],
                'Norte': ['Norte', 'Jordán', 'Lagos del Cacique'],
                'Sur': ['Sur', 'Calambeo', 'La Flora'],
                'Oriente': ['Oriente', 'Simón Bolívar', 'El Bosque']
            },
            'Villavicencio': {
                'Centro': ['Centro', 'Barzal', 'Séptima Brigada'],
                'Norte': ['Norte', 'La Esperanza', 'Caudal'],
                'Sur': ['Sur', 'La Grama', 'Modelo'],
                'Oriente': ['Oriente', 'Calle 40', 'Cumaral']
            },
            'Pasto': {
                'Centro': ['Centro', 'Santiago', 'San Andrés'],
                'Norte': ['Norte', 'Santalucía', 'Pandiaco'],
                'Sur': ['Sur', 'Tunal', 'Obelisco'],
                'Oriente': ['Oriente', 'Anganoy', 'La Aurora']
            },
            'Armenia': {
                'Centro': ['Centro', 'Calarcá', 'La Granja'],
                'Norte': ['Norte', 'Quindío', 'Bosques de Pina'],
                'Sur': ['Sur', 'El Edén', 'La Esmeralda'],
                'Oriente': ['Oriente', 'La Esperanza', 'El Salado']
            },
            'Montería': {
                'Centro': ['Centro', 'La Castellana', 'El Recreo'],
                'Norte': ['Norte', 'El Edén', 'El Paraíso'],
                'Sur': ['Sur', 'La Granja', 'El Progreso'],
                'Oriente': ['Oriente', 'El Recreo', 'La Esmeralda']
            },
            'Puente Nacional': {
                'Agudelo': [],
                'Alto Cantano': [],
                'Alto Capilla': [],
                'Alto Guamito': [],
                'Alto San Dimas': [],
                'Alto Semisa': [],
                'Bajo Cantano': [],
                'Bajo Guamito': [],
                'Bajo San Dimas': [],
                'Bajo Semisa': [],
                'Capilla': [],
                'Cristales': [],
                'Culebrilla': [],
                'El Injerto': [],
                'El Morro': [],
                'Estancia González': [],
                'Iroba': [],
                'Jarantiva': [],
                'La Cuchilla': [],
                'Los Robles': [],
                'Mata de Ramo': [],
                'Medios': [],
                'Montes': [],
                'Pantanillo': [],
                'Páramo': [],
                'Peñitas': [],
                'Petaqueros': [],
                'Popoa Norte': [],
                'Popoa Sur': [],
                'Popoita': [],
                'Resguardo': [],
                'Rincón': [],
                'Rio Suarez': [],
                'Semisa': [],
                'Urumal': []
            }
        };
