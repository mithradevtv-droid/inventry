CREATE TABLE "catalog_products" (
	"id" serial PRIMARY KEY NOT NULL,
	"sku" varchar(80) NOT NULL,
	"name" varchar(180) NOT NULL,
	"category" varchar(80) DEFAULT 'Uncategorized' NOT NULL,
	"unit_cost" numeric(10, 2) DEFAULT '0.00' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_products_sku_unique" UNIQUE("sku")
);

CREATE TABLE "marketplace_listings" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_id" integer NOT NULL,
	"platform" varchar(32) NOT NULL,
	"title" varchar(240) NOT NULL,
	"price" numeric(10, 2) DEFAULT '0.00' NOT NULL,
	"stock" integer DEFAULT 0 NOT NULL,
	"status" varchar(24) DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "platform_returns" (
	"id" serial PRIMARY KEY NOT NULL,
	"listing_id" integer NOT NULL,
	"order_id" varchar(80) NOT NULL,
	"awb" varchar(80) DEFAULT '' NOT NULL,
	"type" varchar(32) NOT NULL,
	"quantity" integer NOT NULL,
	"status" varchar(24) DEFAULT 'in_transit' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "marketplace_listings" ADD CONSTRAINT "marketplace_listings_product_id_catalog_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."catalog_products"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "platform_returns" ADD CONSTRAINT "platform_returns_listing_id_marketplace_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."marketplace_listings"("id") ON DELETE restrict ON UPDATE no action;
CREATE INDEX "catalog_products_name_idx" ON "catalog_products" USING btree ("name");
CREATE UNIQUE INDEX "marketplace_listings_product_platform_unique" ON "marketplace_listings" USING btree ("product_id","platform");
CREATE INDEX "marketplace_listings_updated_at_idx" ON "marketplace_listings" USING btree ("updated_at");
CREATE UNIQUE INDEX "platform_returns_order_listing_unique" ON "platform_returns" USING btree ("order_id","listing_id");

-- Block Supabase's public REST API; the app connects directly and is unaffected.
ALTER TABLE catalog_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_returns ENABLE ROW LEVEL SECURITY;
