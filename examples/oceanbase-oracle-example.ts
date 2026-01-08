import { MSchema } from '../src/MSchema';

async function main() {
  console.log('=== OceanBase Oracle 模式示例 ===\n');

  // 创建 OceanBase Oracle 模式连接配置
  const oceanbaseConfig = {
    host: process.env.OCEANBASE_HOST || 'localhost',
    port: parseInt(process.env.OCEANBASE_PORT || '2883'), // OceanBase 默认端口
    type: 'oceanbase-oracle' as const,
    user: process.env.OCEANBASE_USER || 'your_username',
    password: process.env.OCEANBASE_PASSWORD || '',
    
    sampleData: {
      limit: 3,
      excludeBinaryData: true,
      excludeTextData: false,
    },
  };

  try {
    // 初始化 MSchema
    const mschema = new MSchema(oceanbaseConfig);

    // 连接到数据库
    console.log('正在连接到 OceanBase Oracle 模式...');
    await mschema.connect();
    console.log('连接成功！\n');

    // 获取所有 schemas (用户)
    console.log('获取所有用户 schemas...');
    const schemas = await mschema.getDatabaseNames();
    console.log(`找到 ${schemas.length} 个 schemas:`, schemas.slice(0, 5), '\n');

    // 选择一个 schema 进行详细查询
    const targetSchema = process.env.OCEANBASE_SCHEMA || schemas[0];
    if (!targetSchema) {
      console.log('未找到可用的 schema，请设置 OCEANBASE_SCHEMA 环境变量');
      return;
    }
    console.log(`正在分析 schema: ${targetSchema}...\n`);

    // 获取完整的 schema 信息（包括所有表和列的详细信息）
    console.log('正在获取完整的 schema 信息（包括列定义和示例数据）...');
    const startTime = Date.now();
    const database = await mschema.getDatabase(targetSchema);
    const endTime = Date.now();
    
    console.log(`\n获取完成！耗时: ${endTime - startTime}ms\n`);

    // 显示数据库详细信息
    console.log('=== Schema 详细信息 ===');
    console.log(`Schema ID: ${database.getId()}`);
    console.log(`Schema 名称: ${database.getName()}`);
    console.log(`表总数: ${database.getTableNames().length}\n`);

    // 显示前3个表的结构
    const tableNames = database.getTableNames().slice(0, 3);
    for (const tableName of tableNames) {
      const table = database.getTable(tableName);
      if (!table) continue;
      
      console.log(`\n表名: ${table.getName()}`);
      const columns = table.getColumns();
      console.log(`列数: ${columns.length}`);
      console.log('列信息:');
      
      columns.forEach((column, index) => {
        console.log(`  ${index + 1}. ${column.name}`);
        console.log(`     类型: ${column.type}`);
        console.log(`     可空: ${column.nullable ? 'YES' : 'NO'}`);
        console.log(`     主键: ${column.isPrimaryKey ? 'YES' : 'NO'}`);
        if (column.defaultValue) {
          console.log(`     默认值: ${column.defaultValue}`);
        }
        if (column.description) {
          console.log(`     描述: ${column.description}`);
        }
        if (column.examples && column.examples.length > 0) {
          console.log(`     示例数据: ${column.examples.join(', ')}`);
        }
      });
    }

    // 生成格式化输出
    console.log('\n\n=== 格式化输出 ===\n');
    const formatted = database.toString();
    console.log('格式化文档（前500字符预览）:');
    console.log(formatted.substring(0, 500));
    console.log('...\n');

    // 断开连接
    await mschema.disconnect();
    console.log('已断开连接');

  } catch (error) {
    console.error('发生错误:', error);
  }
}

// 运行示例
main().catch(console.error);
