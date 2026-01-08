import { MSchema } from '../src';

/**
 * 配置示例：展示如何使用新的 sample data 配置选项
 */
async function main() {
  // 示例 1: 使用默认配置（limit=3, 去除二进制数据, 保留文本数据）
  const schema1 = new MSchema({
    host: 'localhost',
    port: 3306,
    type: 'mysql',
    user: 'root',
    password: 'password',
  });

  // 示例 2: 自定义 sample data 大小
  const schema2 = new MSchema({
    host: 'localhost',
    port: 3306,
    type: 'mysql',
    user: 'root',
    password: 'password',
    sampleData: {
      limit: 5, // 每列获取5个示例数据
    },
  });

  // 示例 3: 保留二进制数据
  const schema3 = new MSchema({
    host: 'localhost',
    port: 3306,
    type: 'mysql',
    user: 'root',
    password: 'password',
    sampleData: {
      limit: 10,
      excludeBinaryData: false, // 不去除二进制数据
    },
  });

  // 示例 4: 去除文本类型数据（适合只关注结构化数据的场景）
  const schema4 = new MSchema({
    host: 'localhost',
    port: 3306,
    type: 'mysql',
    user: 'root',
    password: 'password',
    sampleData: {
      limit: 3,
      excludeBinaryData: true, // 去除二进制数据（默认）
      excludeTextData: true,   // 去除文本类型数据（TEXT, LONGTEXT等）
    },
  });

  // 示例 5: 完整配置示例
  const schema5 = new MSchema({
    host: 'localhost',
    port: 5432,
    type: 'postgresql',
    user: 'postgres',
    password: 'password',
    database: 'mydb',
    sampleData: {
      limit: 7,              // 获取7个示例
      excludeBinaryData: false, // 保留二进制数据
      excludeTextData: false,   // 保留文本数据
    },
  });

  try {
    await schema1.connect();
    
    // 获取数据库信息时，会自动应用配置的过滤规则
    const database = await schema1.getDatabase('test_db');
    
    console.log('数据库信息：', database.toJSON());
    
    await schema1.disconnect();
  } catch (error) {
    console.error('错误：', error);
  }
}

// 配置说明：
/**
 * sampleData: SampleDataConfig (可选)
 *   
 *   limit: number (默认: 3)
 *     - 控制每列获取的示例数据数量
 *     - 值越大，获取的示例越多，但查询时间也会增加
 *   
 *   excludeBinaryData: boolean (默认: true)
 *     - 是否在获取 sample data 时跳过二进制类型字段
 *     - 二进制字段包括: BINARY, VARBINARY, BLOB, BYTEA 等
 *     - 设置为 true 可以提高查询性能，避免获取大型二进制数据
 *   
 *   excludeTextData: boolean (默认: false)
 *     - 是否在获取 sample data 时跳过文本类型字段
 *     - 文本字段包括: TEXT, LONGTEXT, CLOB, NCLOB 等
 *     - 设置为 true 适用于只关注结构化数据的场景
 */

if (require.main === module) {
  main();
}
