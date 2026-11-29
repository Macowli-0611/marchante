ALTER TABLE sales ADD COLUMN client_sale_id uuid, ADD COLUMN request_hash text;
CREATE UNIQUE INDEX sales_business_client_sale_idx ON sales (business_id, client_sale_id)
  WHERE client_sale_id IS NOT NULL;

-- El cero anterior no indicaba si el vendedor había comprobado el costo.
-- Un costo positivo ya es conocido, incluso en las líneas históricas.
ALTER TABLE products ADD COLUMN zero_cost_confirmed boolean NOT NULL DEFAULT false;
ALTER TABLE order_items ADD COLUMN zero_cost_confirmed boolean NOT NULL DEFAULT false;
ALTER TABLE sale_items ADD COLUMN zero_cost_confirmed boolean NOT NULL DEFAULT false;
