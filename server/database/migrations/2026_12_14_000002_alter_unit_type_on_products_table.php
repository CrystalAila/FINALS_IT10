<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (DB::getDriverName() === 'mysql') {
            if (Schema::hasTable('products') && Schema::hasColumn('products', 'unit_type')) {
                DB::statement("ALTER TABLE products MODIFY COLUMN unit_type VARCHAR(50) NULL DEFAULT 'per_head'");
            }
            if (Schema::hasTable('order_items') && Schema::hasColumn('order_items', 'unit_type')) {
                DB::statement("ALTER TABLE order_items MODIFY COLUMN unit_type VARCHAR(50) NULL DEFAULT 'per_head'");
            }
        } else {
            if (Schema::hasTable('products') && Schema::hasColumn('products', 'unit_type')) {
                Schema::table('products', function (Blueprint $table) {
                    $table->string('unit_type', 50)->nullable()->default('per_head')->change();
                });
            }
            if (Schema::hasTable('order_items') && Schema::hasColumn('order_items', 'unit_type')) {
                Schema::table('order_items', function (Blueprint $table) {
                    $table->string('unit_type', 50)->nullable()->default('per_head')->change();
                });
            }
        }

        // Convert all existing egg products (and legacy tray/piece units) to per_dozen
        if (Schema::hasTable('products') && Schema::hasColumn('products', 'unit_type')) {
            DB::statement("UPDATE products SET unit_type = 'per_dozen' WHERE category = 'eggs' OR unit_type IN ('per_tray', 'per_piece')");
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Keep VARCHAR(50) to prevent truncating existing 'per_dozen' values
    }
};
