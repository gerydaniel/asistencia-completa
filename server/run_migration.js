const pool = require('./db');
const fs = require('fs');
const path = require('path');

async function runMigration() {
    console.log('🚀 Starting database migration...\n');

    try {
        // Read migration file
        const migrationPath = path.join(__dirname, 'migrations', '001_advanced_reporting.sql');
        const sql = fs.readFileSync(migrationPath, 'utf8');

        console.log('📄 Executing migration SQL...');
        await pool.query(sql);

        console.log('✓ Migration completed successfully!\n');

        // Verify new tables
        console.log('🔍 Verifying new tables...');
        
        const tables = await pool.query(`
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'transaccional' 
            AND table_name IN ('usuarios_app', 'ajustes_marcaje')
        `);

        console.log(`✓ Found ${tables.rows.length} new tables:`);
        tables.rows.forEach(row => console.log(`  - ${row.table_name}`));

        // Verify new columns
        console.log('\n🔍 Verifying new columns in asistencias...');
        
        const columns = await pool.query(`
            SELECT column_name 
            FROM information_schema.columns 
            WHERE table_schema = 'transaccional' 
            AND table_name = 'asistencias'
            AND column_name IN ('origen', 'ajuste_id', 'atraso_minutos')
        `);

        console.log(`✓ Found ${columns.rows.length} new columns:`);
        columns.rows.forEach(row => console.log(`  - ${row.column_name}`));

        // Verify indexes
        console.log('\n🔍 Verifying indexes...');
        
        const indexes = await pool.query(`
            SELECT indexname 
            FROM pg_indexes 
            WHERE schemaname = 'transaccional' 
            AND indexname LIKE 'idx_%'
        `);

        console.log(`✓ Found ${indexes.rows.length} indexes`);

        // Verify view
        console.log('\n🔍 Verifying view...');
        
        const views = await pool.query(`
            SELECT table_name 
            FROM information_schema.views 
            WHERE table_schema = 'transaccional' 
            AND table_name = 'v_asistencias_completas'
        `);

        console.log(`✓ View created: ${views.rows.length > 0 ? 'YES' : 'NO'}`);

        console.log('\n✅ Migration verification complete!');
        console.log('\n📋 Next steps:');
        console.log('  1. Update .env file with configuration');
        console.log('  2. Restart server with: node index_new.js');
        console.log('  3. Test new endpoints');

        process.exit(0);
    } catch (error) {
        console.error('❌ Migration failed:', error.message);
        console.error('\nDetails:', error);
        process.exit(1);
    }
}

runMigration();
