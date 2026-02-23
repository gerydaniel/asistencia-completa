const pool = require('./db');

/**
 * Script para limpiar registros de personas sin enrolamiento biométrico
 * Ejecutar este script UNA VEZ para corregir datos históricos
 */
async function limpiarRegistrosSinEnrolamiento() {
    console.log('🧹 Limpiando registros de personas sin enrolamiento...\n');

    try {
        // 1. Encontrar personas con asistencias pero sin enrolamiento
        const query = `
            SELECT 
                p.id,
                p.cedula,
                p.nombre,
                p.paterno,
                COUNT(a.id) as total_registros
            FROM transaccional.personas p
            LEFT JOIN transaccional.asistencias a ON p.id = a.persona_id
            WHERE (p.face_descriptor IS NULL OR p.foto_referencia IS NULL)
            AND a.id IS NOT NULL
            GROUP BY p.id, p.cedula, p.nombre, p.paterno
            ORDER BY total_registros DESC
        `;

        const result = await pool.query(query);

        if (result.rows.length === 0) {
            console.log('✅ No se encontraron registros inconsistentes');
            process.exit(0);
        }

        console.log(`⚠️  Encontradas ${result.rows.length} personas con registros pero sin enrolamiento:\n`);
        
        result.rows.forEach((persona, idx) => {
            console.log(`${idx + 1}. ${persona.nombre} ${persona.paterno} (${persona.cedula})`);
            console.log(`   - Registros: ${persona.total_registros}`);
        });

        console.log('\n❓ ¿Desea eliminar estos registros? (y/n)');
        console.log('   Presione Ctrl+C para cancelar\n');

        // Para ejecución automática, descomente la siguiente línea:
        // const respuesta = 'y';
        
        // Para ejecución manual, comente la línea anterior y descomente:
        const readline = require('readline');
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        rl.question('Respuesta: ', async (respuesta) => {
            if (respuesta.toLowerCase() === 'y') {
                console.log('\n🗑️  Eliminando registros...');

                for (const persona of result.rows) {
                    const deleteResult = await pool.query(
                        'DELETE FROM transaccional.asistencias WHERE persona_id = $1',
                        [persona.id]
                    );
                    console.log(`✓ Eliminados ${deleteResult.rowCount} registros de ${persona.nombre} ${persona.paterno}`);
                }

                console.log('\n✅ Limpieza completada');
                console.log('\n📝 Nota: Estas personas deben completar el enrolamiento biométrico');
                console.log('   antes de poder registrar asistencia nuevamente.');
            } else {
                console.log('\n❌ Operación cancelada');
            }

            rl.close();
            process.exit(0);
        });

    } catch (error) {
        console.error('❌ Error:', error.message);
        process.exit(1);
    }
}

limpiarRegistrosSinEnrolamiento();
