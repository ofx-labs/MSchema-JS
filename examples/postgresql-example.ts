import { MSchema } from '../src';

async function main() {
  // 创建 PostgreSQL 连接
  const mschema = new MSchema({
    host: 'localhost',
    port: 5432,
    type: 'postgresql',
    user: 'postgres',
    password: 'your_password',
    database: 'postgres',
  });

  try {
    // 连接数据库
    await mschema.connect();
    console.log('连接成功！');

    // 获取所有数据库
    const databases = await mschema.getDatabaseNames();
    console.log('可用数据库:', databases);

    // 获取指定数据库的完整信息
    const db = await mschema.getDatabase('your_database_name');
    console.log('\n数据库完整信息:');
    console.log(db.toString());

  } catch (error) {
    console.error('错误:', error);
  } finally {
    // 断开连接
    await mschema.disconnect();
    console.log('\n连接已关闭');
  }
}

main();
