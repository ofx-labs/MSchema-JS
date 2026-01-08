import { MSchema } from '../src';

async function main() {
  // 创建 SQLite 连接
  const mschema = new MSchema({
    host: '',  // SQLite 不需要 host
    port: 0,   // SQLite 不需要 port
    type: 'sqlite',
    database: './example.db',  // SQLite 数据库文件路径
  });

  try {
    // 连接数据库
    await mschema.connect();
    console.log('连接成功！');

    // 获取数据库信息
    const databases = await mschema.getDatabaseNames();
    const dbName = databases[0];
    
    const db = await mschema.getDatabase(dbName);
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
