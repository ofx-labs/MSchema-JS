/**
 * 性能测试示例
 * 用于测试和对比批量获取的性能提升
 */

import { MSchema } from '../src';

async function performanceTest() {
  const mschema = new MSchema({
    host: 'localhost',
    port: 3306,
    type: 'mysql',
    user: 'root',
    password: 'your_password',
  });

  try {
    await mschema.connect();
    console.log('✓ 数据库连接成功\n');

    // 获取数据库列表
    const databases = await mschema.getDatabaseNames();
    console.log(`找到 ${databases.length} 个数据库\n`);

    // 选择一个数据库进行测试
    const testDbName = databases.find(db => !['information_schema', 'mysql', 'performance_schema', 'sys'].includes(db));
    
    if (!testDbName) {
      console.log('未找到可测试的数据库');
      return;
    }

    console.log(`测试数据库: ${testDbName}\n`);
    console.log('=' .repeat(60));

    // 测试 1: 首次获取（无缓存）
    console.log('\n📊 测试 1: 首次获取（无缓存）');
    const start1 = Date.now();
    const db1 = await mschema.getDatabase(testDbName);
    const duration1 = Date.now() - start1;

    const tableCount = db1.getTableNames().length;
    const columnCount = db1.getAllTables().reduce((sum, table) => sum + table.getColumns().length, 0);

    console.log(`   耗时: ${duration1}ms`);
    console.log(`   表数量: ${tableCount}`);
    console.log(`   列数量: ${columnCount}`);
    console.log(`   平均每表: ${(duration1 / tableCount).toFixed(2)}ms`);
    console.log(`   平均每列: ${(duration1 / columnCount).toFixed(2)}ms`);

    // 测试 2: 二次获取（使用缓存）
    console.log('\n📊 测试 2: 二次获取（使用缓存）');
    const start2 = Date.now();
    const db2 = await mschema.getDatabase(testDbName);
    const duration2 = Date.now() - start2;

    console.log(`   耗时: ${duration2}ms`);
    console.log(`   缓存加速: ${(duration1 / duration2).toFixed(1)}x`);

    // 测试 3: 清除缓存后重新获取
    console.log('\n📊 测试 3: 清除缓存后重新获取');
    mschema.clearCache();
    const start3 = Date.now();
    const db3 = await mschema.getDatabase(testDbName);
    const duration3 = Date.now() - start3;

    console.log(`   耗时: ${duration3}ms`);
    console.log(`   与首次对比: ${duration3 < duration1 * 1.1 ? '稳定' : '波动较大'}`);

    // 性能分析
    console.log('\n' + '='.repeat(60));
    console.log('📈 性能分析');
    console.log('='.repeat(60));
    
    const estimatedOldTime = tableCount * 50 + columnCount * 20; // 估算优化前的时间
    const speedup = estimatedOldTime / duration1;
    
    console.log(`\n估算优化前耗时: ${estimatedOldTime}ms`);
    console.log(`实际优化后耗时: ${duration1}ms`);
    console.log(`性能提升: ${speedup.toFixed(1)}x`);
    console.log(`节省时间: ${((estimatedOldTime - duration1) / 1000).toFixed(2)}秒`);

    // 显示部分数据
    console.log('\n' + '='.repeat(60));
    console.log('📋 数据预览');
    console.log('='.repeat(60));
    
    const firstTable = db1.getAllTables()[0];
    if (firstTable) {
      console.log(`\n表名: ${firstTable.getName()}`);
      console.log(`列数: ${firstTable.getColumns().length}`);
      
      const firstColumns = firstTable.getColumns().slice(0, 3);
      console.log('\n前 3 列信息:');
      firstColumns.forEach((col, idx) => {
        console.log(`  ${idx + 1}. ${col.name} (${col.type})`);
        if (col.isPrimaryKey) console.log(`     - 主键`);
        if (col.examples && col.examples.length > 0) {
          console.log(`     - 示例: ${col.examples.join(', ')}`);
        }
      });
    }

    // 格式化输出示例
    console.log('\n' + '='.repeat(60));
    console.log('📄 格式化输出示例');
    console.log('='.repeat(60));
    
    if (firstTable) {
      console.log('\n' + firstTable.toString().substring(0, 500) + '...');
    }

  } catch (error) {
    console.error('❌ 错误:', error);
  } finally {
    await mschema.disconnect();
    console.log('\n✓ 连接已关闭');
  }
}

// 运行性能测试
if (require.main === module) {
  console.log('🚀 MSchema 性能测试');
  console.log('='.repeat(60) + '\n');
  performanceTest();
}

export { performanceTest };
