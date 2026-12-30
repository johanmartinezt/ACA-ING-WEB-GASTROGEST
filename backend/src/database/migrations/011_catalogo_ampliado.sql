USE gastrogest;

ALTER TABLE menu_items
  MODIFY COLUMN category ENUM('Entradas', 'Platos', 'Bebidas', 'Cócteles') NOT NULL;

INSERT IGNORE INTO menu_items
  (category, name, description, ingredients, flavor_profile, price, available, featured, daily_limit)
VALUES
  ('Entradas', 'Arepitas con hogao', 'Arepitas doradas acompañadas de hogao de la casa.', 'Maíz, tomate, cebolla larga y queso fresco.', 'Crocante y casero.', 16000, TRUE, FALSE, 30),
  ('Entradas', 'Patacones con guacamole', 'Porción de patacones recién hechos con guacamole.', 'Plátano verde, aguacate, limón y cilantro.', 'Fresco y salado.', 19000, TRUE, TRUE, 28),
  ('Entradas', 'Croquetas de pollo', 'Croquetas cremosas con salsa de ajo suave.', 'Pollo, papa, queso y ajo.', 'Suave y dorado.', 22000, TRUE, FALSE, 24),
  ('Entradas', 'Nachos para compartir', 'Nachos con queso fundido, pico de gallo y fríjol.', 'Maíz, queso, tomate, cebolla y fríjol.', 'Crujiente y ligeramente picante.', 28000, TRUE, TRUE, 20),
  ('Entradas', 'Chorizo artesanal con papa criolla', 'Chorizo asado con papa criolla y chimichurri.', 'Chorizo, papa criolla, perejil y ajo.', 'Ahumado y aromático.', 26000, TRUE, FALSE, 22),
  ('Entradas', 'Ceviche de camarón', 'Camarones frescos en salsa cítrica con tostadas.', 'Camarón, limón, cebolla morada y cilantro.', 'Cítrico y fresco.', 32000, TRUE, TRUE, 16),
  ('Entradas', 'Bruschettas de tomate', 'Pan tostado con tomate marinado y albahaca.', 'Pan, tomate, aceite de oliva y albahaca.', 'Fresco y herbáceo.', 18000, TRUE, FALSE, 25),
  ('Entradas', 'Alitas de la casa', 'Alitas glaseadas con salsa de la casa y bastones de apio.', 'Pollo, salsa de la casa y apio.', 'Dulce, picante y ahumado.', 30000, TRUE, FALSE, 24),
  ('Platos', 'Lomo en salsa de champiñones', 'Lomo a la plancha con salsa cremosa y papas rústicas.', 'Lomo de res, champiñones, crema y papa.', 'Cremoso y sabroso.', 52000, TRUE, TRUE, 18),
  ('Platos', 'Pechuga al limón', 'Pechuga a la plancha con arroz y vegetales salteados.', 'Pollo, limón, arroz y vegetales.', 'Cítrico y ligero.', 39000, TRUE, FALSE, 24),
  ('Platos', 'Costillas BBQ', 'Costillas cocidas lentamente con papas y ensalada.', 'Costilla de cerdo, salsa BBQ, papa y vegetales.', 'Ahumado y dulce.', 54000, TRUE, TRUE, 16),
  ('Platos', 'Pasta Alfredo con pollo', 'Pasta en salsa cremosa con pollo y parmesano.', 'Pasta, pollo, crema, mantequilla y parmesano.', 'Cremoso y suave.', 42000, TRUE, FALSE, 22),
  ('Platos', 'Arroz cremoso de mariscos', 'Arroz meloso con mariscos y un toque de limón.', 'Arroz, camarón, calamar, pescado y limón.', 'Marino y cítrico.', 56000, TRUE, FALSE, 14),
  ('Platos', 'Bowl de vegetales asados', 'Base de arroz con vegetales asados y vinagreta.', 'Arroz, zanahoria, zucchini, champiñones y semillas.', 'Fresco y tostado.', 35000, TRUE, FALSE, 20),
  ('Platos', 'Hamburguesa de pollo crocante', 'Pollo crocante con lechuga, tomate y salsa de miel.', 'Pan, pollo, lechuga, tomate y salsa de miel.', 'Crocante y ligeramente dulce.', 37000, TRUE, FALSE, 24),
  ('Platos', 'Trucha al ajillo', 'Trucha dorada con papas criollas y ensalada.', 'Trucha, ajo, mantequilla, papa criolla y vegetales.', 'Suave y aromático.', 49000, TRUE, FALSE, 16),
  ('Bebidas', 'Limonada de coco', 'Limonada cremosa preparada con coco.', 'Limón, coco, agua y hielo.', 'Cítrico y cremoso.', 14000, TRUE, TRUE, 40),
  ('Bebidas', 'Limonada de hierbabuena', 'Limonada fría con hojas frescas de hierbabuena.', 'Limón, hierbabuena, agua y hielo.', 'Cítrico y herbal.', 12000, TRUE, FALSE, 40),
  ('Bebidas', 'Jugo de mango', 'Jugo de mango servido frío.', 'Mango, agua y hielo.', 'Frutal y dulce.', 12000, TRUE, FALSE, 35),
  ('Bebidas', 'Jugo de frutos rojos', 'Mezcla de frutos rojos con hielo.', 'Fresa, mora, frambuesa, agua y hielo.', 'Frutal y ácido.', 14000, TRUE, FALSE, 32),
  ('Bebidas', 'Té frío de durazno', 'Té negro frío con durazno.', 'Té negro, durazno y hielo.', 'Ligero y afrutado.', 11000, TRUE, FALSE, 40),
  ('Bebidas', 'Soda de maracuyá', 'Soda gasificada con pulpa de maracuyá.', 'Maracuyá, soda y hielo.', 'Ácido y refrescante.', 14000, TRUE, FALSE, 36),
  ('Bebidas', 'Café americano', 'Café recién preparado.', 'Café y agua.', 'Intenso y aromático.', 8000, TRUE, FALSE, 50),
  ('Bebidas', 'Capuchino', 'Espresso con leche vaporizada y espuma.', 'Café espresso y leche.', 'Cremoso y tostado.', 11000, TRUE, FALSE, 40),
  ('Cócteles', 'Mojito clásico', 'Ron blanco, lima y hierbabuena con soda.', 'Ron blanco, lima, hierbabuena y soda.', 'Cítrico y herbal.', 26000, TRUE, TRUE, 30),
  ('Cócteles', 'Margarita clásica', 'Tequila con naranja y limón en copa escarchada.', 'Tequila, licor de naranja, limón y sal.', 'Cítrico y equilibrado.', 28000, TRUE, FALSE, 26),
  ('Cócteles', 'Gin tonic de pepino', 'Gin con tónica, pepino y un toque de romero.', 'Gin, agua tónica, pepino y romero.', 'Seco y fresco.', 30000, TRUE, TRUE, 24),
  ('Cócteles', 'Piña colada', 'Cóctel cremoso de piña y coco.', 'Ron blanco, piña, coco y hielo.', 'Tropical y dulce.', 29000, TRUE, FALSE, 26),
  ('Cócteles', 'Spritz de maracuyá', 'Cóctel burbujeante con maracuyá y naranja.', 'Espumante, maracuyá, soda y naranja.', 'Frutal y ligero.', 29000, TRUE, FALSE, 26),
  ('Cócteles', 'Moscow mule', 'Vodka con jengibre y limón servido frío.', 'Vodka, cerveza de jengibre y limón.', 'Especiado y cítrico.', 28000, TRUE, FALSE, 28);
