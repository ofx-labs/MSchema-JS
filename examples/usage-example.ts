/**
 * 基础使用示例
 * 这个文件演示了 MSchema 的核心用法
 */

import { MSchema } from '../src';

async function basicUsage() {
  // 1. 创建 MSchema 实例
  const mschema = new MSchema({
    host: 'localhost',
    port: 3306,
    type: 'mysql',
    user: 'root',
    password: 'password',
  });

  try {
    // 2. 连接数据库
    await mschema.connect();

    // 3. 获取数据库信息并格式化输出
    const db = await mschema.getDatabase('test_db');
    
    // 输出格式：[DB_ID] {dbname} \n [Schema] \n #Table: {tableName} [(columnName: columnType, [Primary Key, ] [desc,] Examples: [a1, a2 ,a3])]
    console.log(db.toString());
    
    // 4. 获取特定表的信息
    const table = db.getTable('users');
    if (table) {
      // 输出格式：#Table: {tableName} [(columnName: columnType, [Primary Key, ] [desc,] Examples: [a1, a2 ,a3])]
      console.log(table.toString());
    }

    // 5. 遍历所有表
    for (const tableName of db.getTableNames()) {
      const t = db.getTable(tableName);
      if (t) {
        console.log(`\n${t.toString()}`);
      }
    }

    // 6. 获取列的详细信息
    if (table) {
      const columns = table.getColumns();
      columns.forEach(col => {
        console.log(`列: ${col.name}, 类型: ${col.type}, 主键: ${col.isPrimaryKey}`);
        if (col.examples) {
          console.log(`示例数据: ${col.examples.join(', ')}`);
        }
      });
    }

  } catch (error) {
    console.error('错误:', error);
  } finally {
    // 7. 断开连接
    await mschema.disconnect();
  }
}

// 运行示例
if (require.main === module) {
  basicUsage();
}

export { basicUsage };
