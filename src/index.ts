// 导出主类
export { MSchema } from './MSchema.js';

// 导出类型
export * from './types/index.js';

// 导出模型
export { Database, Table } from './models/index.js';

// 导出连接器（供高级用户使用）
export { 
  BaseConnector, 
  MySQLConnector, 
  PostgreSQLConnector, 
  SQLiteConnector,
  ConnectorFactory 
} from './connectors/index.js';
