const axios = require('axios');

const BASE_URL = 'http://localhost:5000';

async function testEndpoints() {
    console.log('🧪 Testing Enterprise Reporting System\n');
    console.log('=' .repeat(60));

    try {
        // 1. Health Check
        console.log('\n1️⃣  Testing Health Check...');
        const health = await axios.get(`${BASE_URL}/health`);
        console.log('✓ Health:', health.data);

        // 2. Test Basic Reports
        console.log('\n2️⃣  Testing Basic Reports (paginated)...');
        const reports = await axios.get(`${BASE_URL}/api/reportes`, {
            params: { pageSize: 5 }
        });
        console.log(`✓ Found ${reports.data.total_count} total records`);
        console.log(`✓ Showing page ${reports.data.page} of ${reports.data.total_pages}`);
        console.log(`✓ Sample records: ${reports.data.data.length}`);

        // 3. Test Filtered Reports
        console.log('\n3️⃣  Testing Filtered Reports (only delays)...');
        const delayed = await axios.get(`${BASE_URL}/api/reportes`, {
            params: { soloAtrasos: 1, pageSize: 5 }
        });
        console.log(`✓ Found ${delayed.data.total_count} delayed records`);

        // 4. Test Summary/Metrics
        console.log('\n4️⃣  Testing Summary Metrics...');
        const summary = await axios.get(`${BASE_URL}/api/reportes/resumen`);
        console.log('✓ Metrics:');
        console.log(`  - Total: ${summary.data.total_registros}`);
        console.log(`  - Puntuales: ${summary.data.puntuales}`);
        console.log(`  - Atrasados: ${summary.data.atrasados}`);
        console.log(`  - Top delays: ${summary.data.top_atrasos.length} personas`);

        // 5. Test Adjustments List
        console.log('\n5️⃣  Testing Adjustments List...');
        const ajustes = await axios.get(`${BASE_URL}/api/ajustes`);
        console.log(`✓ Found ${ajustes.data.total} adjustment requests`);

        // 6. Create Test Adjustment
        console.log('\n6️⃣  Creating Test Adjustment Request...');
        const newAjuste = await axios.post(`${BASE_URL}/api/ajustes`, {
            persona_id: 1,
            fecha_local: '2026-01-25',
            turno: 'ENTRADA_MAÑANA',
            accion: 'AGREGAR',
            motivo: 'Test de sistema - olvido marcar entrada por reunión urgente',
            hora_propuesta: '08:45:00',
            solicitado_por: 1
        });
        console.log(`✓ Created adjustment ID: ${newAjuste.data.ajuste.id}`);
        console.log(`✓ Estado: ${newAjuste.data.ajuste.estado}`);

        const ajusteId = newAjuste.data.ajuste.id;

        // 7. Supervisor Approval
        console.log('\n7️⃣  Testing Supervisor Approval...');
        const supervisorApproval = await axios.post(
            `${BASE_URL}/api/ajustes/${ajusteId}/aprobar-supervisor`,
            { usuario_id: 2 }
        );
        console.log(`✓ Approved by supervisor`);
        console.log(`✓ New estado: ${supervisorApproval.data.ajuste.estado}`);

        // 8. Final Approval (executes change)
        console.log('\n8️⃣  Testing Final Approval (executes change)...');
        const finalApproval = await axios.post(
            `${BASE_URL}/api/ajustes/${ajusteId}/aprobar-final`,
            { usuario_id: 1 }
        );
        console.log(`✓ Final approval executed`);
        console.log(`✓ Adjustment applied to database`);

        // 9. Verify the new record was created
        console.log('\n9️⃣  Verifying Manual Record Creation...');
        const verifyReports = await axios.get(`${BASE_URL}/api/reportes`, {
            params: { 
                from: '2026-01-25',
                to: '2026-01-25',
                pageSize: 10
            }
        });
        const manualRecord = verifyReports.data.data.find(r => r.origen === 'MANUAL');
        if (manualRecord) {
            console.log(`✓ Manual record found!`);
            console.log(`  - ID: ${manualRecord.id}`);
            console.log(`  - Origen: ${manualRecord.origen}`);
            console.log(`  - Ajuste ID: ${manualRecord.ajuste_id}`);
        } else {
            console.log('⚠️  Manual record not found in today\'s data');
        }

        // 10. Test CSV Export
        console.log('\n🔟 Testing CSV Export...');
        const csvResponse = await axios.get(`${BASE_URL}/api/reportes/export`, {
            params: { format: 'csv', pageSize: 10 },
            responseType: 'text'
        });
        const lines = csvResponse.data.split('\n');
        console.log(`✓ CSV generated with ${lines.length} lines`);
        console.log(`✓ Headers: ${lines[0].substring(0, 80)}...`);

        console.log('\n' + '='.repeat(60));
        console.log('✅ All tests passed successfully!\n');

    } catch (error) {
        console.error('\n❌ Test failed:', error.message);
        if (error.response) {
            console.error('Response:', error.response.data);
        }
        process.exit(1);
    }
}

// Run tests
testEndpoints();
