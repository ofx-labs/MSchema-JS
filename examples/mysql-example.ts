import { MSchema } from '../src';

async function main() {
  // 创建 MySQL 连接
  const mschema = new MSchema({
    host: process.env.MYSQL_HOST || 'localhost',
    port: parseInt(process.env.MYSQL_PORT || '3306'),
    type: 'mysql',
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || 'your_password',
  });

  try {
    // 连接数据库
    await mschema.connect();
    console.log('连接成功！');

    // 获取所有数据库
    const databases = await mschema.getDatabaseNames();
    console.log('可用数据库:', databases);

    // 获取指定数据库的完整信息
    const db = await mschema.getDatabase('test');
    console.log('\n数据库完整信息:');
    console.log(db.toString());

    // 获取指定表的信息
    const table = db.getTable('test11');
    if (table) {
      console.log('\n表信息:');
      console.log(table.toString());
    }

    // 获取所有表名
    console.log('\n所有表名:', db.getTableNames());

  } catch (error) {
    console.error('错误:', error);
  } finally {
    // 断开连接
    await mschema.disconnect();
    console.log('\n连接已关闭');
  }
}

main();
